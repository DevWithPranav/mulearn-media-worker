// GET/HEAD /v1/media/<media_id>: public images.
//
// The browser only ever sees the media id. The worker asks the backend where the
// image is stored (only ATTACHED + PUBLIC images are served), reads it from the
// private bucket and sends it. A copy is kept in Cloudflare's edge cache, so
// repeat views need neither the backend nor R2.
import { resolveMedia, type FetchLike } from "./backend";
import type { Config } from "./config";
import { MEDIA_ID, STORAGE_KEY } from "./grant";
import { errorSummary } from "./http";
import type { Env } from "./types";

/** Browser cache: an id always means the same image (a new image gets a new id). */
export const BROWSER_CACHE_CONTROL = "public, max-age=31536000, immutable";
/**
 * How long the edge keeps a copy. Kept short so a removed image disappears from
 * every edge location within a day (an edge purge only reaches one location).
 */
export const EDGE_CACHE_SECONDS = 86_400;

function notFound(): Response {
  return new Response("Not found", {
    status: 404,
    headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" },
  });
}

function unavailable(): Response {
  return new Response("Could not load the image", {
    status: 502,
    headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" },
  });
}

export function edgeCache(): Cache | undefined {
  return (globalThis as { caches?: CacheStorage }).caches?.default;
}

export function cacheKey(origin: string, mediaId: string): Request {
  return new Request(`${origin}/v1/media/${mediaId}`, { method: "GET" });
}

function forBrowser(res: Response, method: string): Response {
  const headers = new Headers(res.headers);
  headers.set("Cache-Control", BROWSER_CACHE_CONTROL);
  return new Response(method === "HEAD" ? null : res.body, { status: res.status, headers });
}

export async function serveMedia(
  request: Request,
  url: URL,
  mediaId: string,
  env: Env,
  cfg: Config,
  ctx?: ExecutionContext,
  doFetch?: FetchLike,
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  if (!MEDIA_ID.test(mediaId)) return notFound();

  // Cached by id only (no query string), so ?x=1 cannot bypass the cache.
  const cache = edgeCache();
  const key = cacheKey(url.origin, mediaId);
  if (cache) {
    const hit = await cache.match(key);
    if (hit) return forBrowser(hit, request.method);
  }

  let resolved;
  try {
    resolved = await resolveMedia(cfg, mediaId, doFetch);
  } catch (e) {
    console.error("Resolve failed:", errorSummary(e));
    return unavailable();
  }
  if (!resolved || !STORAGE_KEY.test(resolved.storage_key)) return notFound();

  let obj: R2ObjectBody | null;
  try {
    obj = await env.BUCKET.get(resolved.storage_key);
  } catch (e) {
    console.error("R2 read failed:", errorSummary(e));
    return unavailable();
  }
  if (!obj) return notFound();

  const headers = new Headers({
    "Content-Type": obj.httpMetadata?.contentType ?? resolved.mime_type ?? "image/webp",
    "Content-Length": String(obj.size),
    ETag: obj.httpEtag,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": `public, max-age=${EDGE_CACHE_SECONDS}`,
  });
  const res = new Response(obj.body, { status: 200, headers });
  if (cache) {
    // Store a copy without holding up the reply.
    const put = cache.put(key, res.clone()).catch((e) => console.warn("Cache put failed:", errorSummary(e)));
    if (ctx) ctx.waitUntil(put);
    else await put;
  }
  return forBrowser(res, request.method);
}
