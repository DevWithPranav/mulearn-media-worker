// Shared test vector for upload grants. TEST ONLY: this key pair is public and
// must never be used outside tests.
//
// TOKEN was made by the backend's signing code (mulearnbackend
// utils/tests/media_grant_vector.py holds the same token and key). The worker
// test checks that it accepts it, so a format change on either side breaks a test.

export const KEY_ID = "test-key-1";

/** Public key, as GRANT_PUBLIC_KEYS lists it. */
export const PUBLIC_JWK = {"kty": "EC", "crv": "P-256", "x": "EXOy8wfi9e3Gz-gQipvWeVpH3d6blc0_2_3FDAnu-38", "y": "t1XeCcczcA8VVSQ98jrxKCVsUaUFIfVBB-qB9JUJJR8", "kid": "test-key-1"};

/** Private key, only so tests can sign their own (expired, tampered, ...) grants. */
export const PRIVATE_JWK = {"kty": "EC", "crv": "P-256", "x": "EXOy8wfi9e3Gz-gQipvWeVpH3d6blc0_2_3FDAnu-38", "y": "t1XeCcczcA8VVSQ98jrxKCVsUaUFIfVBB-qB9JUJJR8", "d": "cJwN4nFOhJjks-kH42jHWpqiPT9s3NK0jDimT-a5N2Y"};

/** MEDIA_SERVICE_SECRET that encrypted storage_key_enc (same as helpers.SERVICE_SECRET). */
export const SERVICE_SECRET = "ssssssssssssssssssssssssssssssssssssssss";

/** What storage_key_enc decrypts to. */
export const STORAGE_KEY = "interest_group/cover/7f3c9e2a-1b4d-4c8e-9a10-5d2e6b7c8f90.webp";

export const CLAIMS = {
  "iss": "mulearn-api",
  "aud": "media-worker",
  "sub": "test-user-1",
  "jti": "upl_TestUpload000000000001",
  "media_id": "med_TestMedia0000000000001",
  "purpose": "ig_cover",
  "storage_key_enc": "0l9Q4QSxe65g9wm0kvlFLsgcqskFxIaJKWHiCVbPseZhkARH4mTBZEYUnwGml68k6XUtFGDxYtwmuEHwRZkcgDRoHFKXc1vkTl2CXtPKVFaCdgWluuo7oY5F",
  "max_bytes": 5242880,
  "max_dim": 2000,
  "iat": 1796030000,
  "exp": 4102444800
};

export const TOKEN =
  "eyJhbGciOiJFUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6InRlc3Qta2V5LTEifQ.eyJpc3MiOiJtdWxlYXJuLWFwaSIsImF1ZCI6Im1lZGlhLXdvcmtlciIsInN1YiI6InRlc3QtdXNlci0xIiwianRpIjoidXBsX1Rlc3RVcGxvYWQwMDAwMDAwMDAwMDEiLCJtZWRpYV9pZCI6Im1lZF9UZXN0TWVkaWEwMDAwMDAwMDAwMDAxIiwicHVycG9zZSI6ImlnX2NvdmVyIiwic3RvcmFnZV9rZXlfZW5jIjoiMGw5UTRRU3hlNjVnOXdtMGt2bEZMc2djcXNrRnhJYUpLV0hpQ1ZiUHNlWmhrQVJING1UQlpFWVVud0dtbDY4azZYVXRGR0R4WXR3bXVFSHdSWmtjZ0RSb0hGS1hjMXZrVGwyQ1h0UEtWRmFDZGdXbHV1bzdvWTVGIiwibWF4X2J5dGVzIjo1MjQyODgwLCJtYXhfZGltIjoyMDAwLCJpYXQiOjE3OTYwMzAwMDAsImV4cCI6NDEwMjQ0NDgwMH0.N4BHqBXAmz2-0DM5_p3XNDKfg5hbr4PRnHbe3HPyAYRCHNcUobKkrCb-hM49P9tvXWH40zwH78KDYt5FUdIbHQ";
