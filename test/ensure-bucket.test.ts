import { describe, expect, it } from "vitest";
import { resolveBucket } from "../scripts/deploy-config.mjs";
import { BucketError, ensureBucket, type WranglerResult } from "../scripts/ensure-bucket.mjs";

// Real wrangler 4.160 output (shortened), as seen on the command line.
const NOT_FOUND =
  "\x1b[31mX \x1b[41;31m[\x1b[41;97mERROR\x1b[41;31m]\x1b[0m \x1b[1mA request to the Cloudflare API " +
  "(/accounts/abc/r2/buckets/b) failed.\x1b[0m\n\n  The specified bucket does not exist. [code: 10006]\n";
const ALREADY_OWNED =
  "X [ERROR] A request to the Cloudflare API (/accounts/abc/r2/buckets) failed.\n" +
  "  The bucket you tried to create already exists, and you own it. [code: 10004]\n";
const NOT_LOGGED_IN =
  "X [ERROR] In a non-interactive environment, it's necessary to set a CLOUDFLARE_API_TOKEN environment variable for wrangler to work.\n";
const TWO_ACCOUNTS = "X [ERROR] More than one account available but unable to select one in non-interactive mode.\n";
const AUTH_ERROR = "X [ERROR] A request to the Cloudflare API failed.\n  Authentication error [code: 10000]\n";

/** A fake wrangler: answers each call from `answers` in order and records the calls. */
function fakeWrangler(...answers: WranglerResult[]) {
  const calls: string[][] = [];
  const run = (args: string[]) => {
    calls.push(args);
    const next = answers.shift();
    if (!next) throw new Error(`unexpected wrangler call: ${args.join(" ")}`);
    return next;
  };
  return { run, calls };
}

const ok = (output = ""): WranglerResult => ({ status: 0, output });
const failed = (output: string): WranglerResult => ({ status: 1, output });
const quiet = () => {};

describe("ensureBucket", () => {
  it("does nothing when the bucket exists", () => {
    const w = fakeWrangler(ok('{"name":"mulearn-media-dev"}'));
    expect(ensureBucket("mulearn-media-dev", { run: w.run, log: quiet })).toBe("exists");
    expect(w.calls).toEqual([["r2", "bucket", "info", "mulearn-media-dev", "--json"]]);
  });

  it("creates the bucket when it does not exist (coloured wrangler output)", () => {
    const w = fakeWrangler(failed(NOT_FOUND), ok("Created bucket 'new-bucket'"));
    expect(ensureBucket("new-bucket", { run: w.run, log: quiet })).toBe("created");
    expect(w.calls).toEqual([
      ["r2", "bucket", "info", "new-bucket", "--json"],
      ["r2", "bucket", "create", "new-bucket"],
    ]);
  });

  it("never creates anything in a dry run", () => {
    const w = fakeWrangler(failed(NOT_FOUND));
    const logs: string[] = [];
    expect(ensureBucket("new-bucket", { dryRun: true, run: w.run, log: (m) => logs.push(m) })).toBe("missing");
    expect(w.calls).toHaveLength(1);
    expect(logs.join("\n")).toContain("would create");
  });

  it("still checks an existing bucket in a dry run", () => {
    const w = fakeWrangler(ok());
    expect(ensureBucket("mulearn-media-dev", { dryRun: true, run: w.run, log: quiet })).toBe("exists");
  });

  it("accepts a bucket created by someone else between check and create", () => {
    const w = fakeWrangler(failed(NOT_FOUND), failed(ALREADY_OWNED));
    expect(ensureBucket("new-bucket", { run: w.run, log: quiet })).toBe("exists");
  });

  it.each([
    ["not logged in", NOT_LOGGED_IN],
    ["several accounts, none chosen", TWO_ACCOUNTS],
    ["authentication error", AUTH_ERROR],
    ["no output at all", ""],
  ])("stops (and creates nothing) when the check fails: %s", (_label, output) => {
    const w = fakeWrangler(failed(output));
    expect(() => ensureBucket("mulearn-media-dev", { run: w.run, log: quiet })).toThrow(BucketError);
    expect(w.calls).toHaveLength(1);
  });

  it("stops when wrangler cannot be started", () => {
    const w = fakeWrangler({ status: null, output: "spawn ENOENT" });
    expect(() => ensureBucket("mulearn-media-dev", { run: w.run, log: quiet })).toThrow(/Could not check/);
    expect(w.calls).toHaveLength(1);
  });

  it("shows wrangler's reason when the check fails", () => {
    const w = fakeWrangler(failed(TWO_ACCOUNTS));
    expect(() => ensureBucket("mulearn-media-dev", { run: w.run, log: quiet })).toThrow(/More than one account/);
  });

  it("stops when creating fails for another reason", () => {
    const w = fakeWrangler(failed(NOT_FOUND), failed(AUTH_ERROR));
    expect(() => ensureBucket("new-bucket", { run: w.run, log: quiet })).toThrow(/Could not create R2 bucket "new-bucket"[\s\S]*Authentication error/);
  });

  it("does not treat 'not found' text without the code as a missing bucket", () => {
    // e.g. a worker or account that does not exist: never create a bucket for that.
    const w = fakeWrangler(failed("X [ERROR] Account not found [code: 7003]"));
    expect(() => ensureBucket("mulearn-media-dev", { run: w.run, log: quiet })).toThrow(BucketError);
    expect(w.calls).toHaveLength(1);
  });

  it.each(["", "ab", "Has-Capitals", "-leading", "trailing-", "under_score", "a".repeat(64), "with space"])(
    "refuses the invalid name %j before calling wrangler",
    (name) => {
      const w = fakeWrangler();
      expect(() => ensureBucket(name, { run: w.run, log: quiet })).toThrow(/not a valid R2 bucket name/);
      expect(w.calls).toHaveLength(0);
    },
  );
});

describe("resolveBucket (the bucket that is checked is the bucket that is deployed)", () => {
  it("uses wrangler.toml when no name is given", () => {
    expect(resolveBucket("", "")).toBe("mulearn-media-dev");
    expect(resolveBucket("production", "")).toBe("mulearn-media-prod");
  });

  it("uses the given name", () => {
    expect(resolveBucket("", "other-bucket")).toBe("other-bucket");
  });

  it("refuses an invalid name and an unknown environment", () => {
    expect(() => resolveBucket("", "Bad_Name")).toThrow(/not a valid bucket name/);
    expect(() => resolveBucket("staging", "")).toThrow(/no \[env.staging\] section/);
  });
});
