export declare const DEPLOY_CONFIG: string;
export declare const BUCKET_NAME: RegExp;
export declare function resolveBucket(env: string, bucket: string): string;
export declare function writeDeployConfig(env: string, bucket: string): string;
