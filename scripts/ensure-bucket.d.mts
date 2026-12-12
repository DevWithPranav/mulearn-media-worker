export declare const BUCKET_NOT_FOUND: number;
export declare const BUCKET_ALREADY_OWNED: number;
export declare class BucketError extends Error {}
export interface WranglerResult {
  status: number | null;
  output: string;
}
export declare function ensureBucket(
  name: string,
  options?: {
    dryRun?: boolean;
    run?: (args: string[]) => WranglerResult;
    log?: (message: string) => void;
  },
): "exists" | "created" | "missing";
