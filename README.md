# mulearn-media-worker

Cloudflare Worker that stores and serves images for the mulearn backend. The backend decides
who may upload what; this worker checks and converts the image and is the only thing that can
read or write the private R2 bucket. Image bytes never pass through the backend.


## How it works

| Step | Who | What |
|---|---|---|
| 1 | Browser → backend | `POST /api/v1/media/uploads/` → a signed **upload grant** (ES256 JWT, ~5 min) for one image |
| 2 | Browser → worker | `PUT /v1/uploads/<upload_id>` with the grant and the raw image bytes |
| 3 | Worker | checks grant, size, real type (JPEG/PNG/WebP), pixel limits; scales down, converts to WebP; writes to the R2 key in the grant |
| 4 | Worker → backend | `POST /api/v1/media/internal/uploads/<upload_id>/complete/` (retried); then answers the browser |
| 5 | Browser → backend | saves the record with the `media_id` (e.g. IG `cover_media_id`) |
| 6 | Anyone → worker | `GET /v1/media/<media_id>` → backend lookup (only attached public images) → R2 → edge cache |
| 7 | Backend → worker | cleanup task: `POST /internal/media/batch-delete` for images nothing uses |

The grant carries everything about the upload (media id, storage key, size limit, largest side),
so the worker has no list of upload types of its own. The storage key is **encrypted** in the grant
(`storage_key_enc`, AES-256-GCM with a key derived from `MEDIA_SERVICE_SECRET`, bound to the upload
id), so a browser that decodes the token sees no path.

## Endpoints

| Method | Path | Auth | Notes |
|---|---|---|---|
| `PUT` | `/v1/uploads/<upload_id>` | `Authorization: Bearer <upload grant>` | Raw bytes, `Content-Length` required. CORS for `ALLOWED_ORIGINS` |
| `GET`/`HEAD` | `/v1/media/<media_id>` | none | `Cache-Control: public, max-age=31536000, immutable`; edge copy kept 1 day |
| `POST` | `/internal/media/batch-delete` | `X-Media-Service-Key` | `{"keys": [...≤100], "media_ids": [...]}` → `{"deleted": [...]}` |
| `POST` | `/internal/media/<media_id>/invalidate` | `X-Media-Service-Key` | Drops the cached copy (this edge location) |

## Upload errors

| Status | `code` | Meaning |
|---|---|---|
| 401 | `unauthorized` | Missing, invalid or expired grant |
| 403 | `wrong_upload` | Grant is for another upload id |
| 411 | `length_required` | No `Content-Length` |
| 413 | `too_large` | Bigger than the grant allows |
| 400 | `empty_file` / `bad_request` | Empty or unreadable body |
| 415 | `unsupported_type` / `invalid_image` | Not a JPEG/PNG/WebP, or cannot be decoded |
| 422 | `too_many_pixels` | Over 8192 px per side or 40 megapixels |
| 409 | `already_uploaded` / `upload_not_accepted` | Grant already used for another object, or the backend no longer accepts this upload → request a new grant |
| 502 | `image_service_error` / `backend_unavailable` | Temporary; retrying the same PUT (same grant) is safe |
| 500 | `storage_error` / `server_misconfigured` | See the worker logs |

## Configuration

`[vars]` in `wrangler.toml`: `WEBP_QUALITY`. Per environment (`.env` locally, GitHub environment in CI):

| Name | Kind | Meaning |
|---|---|---|
| `GRANT_PUBLIC_KEYS` | variable | JSON list of the backend's public JWKs (with `kid`); make it with `node scripts/grant-public-key.mjs <pem> <kid>` |
| `MEDIA_SERVICE_SECRET` | secret | Shared with the backend, ≥ 32 characters |
| `ALLOWED_ORIGINS` | variable | Comma-separated frontend origins |
| `PUBLIC_BASE_URL` | variable | Base of image links (`<base>/v1/media/<id>`) |
| `BACKEND_URL` | variable | Backend base URL |
| `R2_BUCKET` | secret or variable, optional | R2 bucket name for the deploy (scripts/deploy-config.mjs); empty = `bucket_name` in `wrangler.toml` |
| `WORKER_DOMAIN` | variable | Custom domain (deploy `--domain`) |
| `MEDIA_DOMAIN` | variable, optional | Second domain for image links |

A missing or invalid value makes every request answer `500 server_misconfigured`; the log names
the setting (never its value).

## Commands

```
npm install
npm run dev        # local worker with simulated R2 and Images (reads .env)
npm test           # vitest
npm run typecheck
npm run deploy     # deploy the dev worker from your machine; production deploys only from CI
```

CI (`.github/workflows/deploy.yml`): branch `dev-server` → dev worker, branch `production` →
production worker. Pull requests run the checks only.

## Tests and the backend

`test/grant-vector.ts` holds a grant signed by the backend's code (the backend has the same vector
in `utils/tests/media_grant_vector.py`). If either side changes the grant format, a test fails.
