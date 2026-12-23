# SunRey public API specifications

Canonical machine-readable definitions for the developer platform.

- `sunrey-chain-v1.openapi.yaml` — chain, accounts, assets, fees, validators, governance, oracles, productive economy, machine economy, interoperability, transactions, events
- `sunrey-exchange-v1.openapi.yaml` — SunRey Exchange v1
- `sunrey-events-v1.md` — versioned event subscriptions and resume
- `sunrey-developer-platform-v1.openapi.yaml` — application registry, credentials, webhooks, sandbox, usage
- `sunrey-consumer-platform-v1.openapi.yaml` — consumer/platform BFF for frontend and Lovable (Phase B)
- `sunrey-webhooks-v1.json` — versioned webhook event and signing schema
- `sunrey-sdk-vectors-v1.json` — cross-language identifiers
- `sunrey-civic-integrity-v1.openapi.yaml` — CIP Integrity API (Wave 9; envelope-wrapped responses)
- `components/cip-envelope-v1.schema.json` — shared Wave 9 response envelope (`cip.api_envelope.v1`)

### Wave 9 civic API conventions

- Every read accepts optional `asOf` (canonical UTC instant); the served instant is echoed in `asOf`.
- Errors: `{code, message, retryable, details}` with closed codes (`NOT_FOUND`, `INVALID_REQUEST`, `UNAUTHENTICATED`, `FORBIDDEN_SCOPE`, `RATE_LIMITED`, `PUBLICATION_DISABLED`, `LICENSE_REQUIRED`, `CONFLICT`, `NOT_ANCHORED_YET`).
- Cursors are opaque base64url tokens binding `namespace`, `asOf`, and offset (see `packages/civic-integrity/src/api/conventions.ts`).
- Money and fixed-point values are decimal strings on the wire; Q32 values may include a `ppm` display field.
- `ETag` on envelope responses equals `envelopeDigest`.
- `sunrey-consumer-bff-v1.openapi.yaml` — Consumer BFF / Lovable orchestration API (`/api/v1`), including Phase C payments and recipients. Not the chain `/v1` gateway.

Public API version: **v1**

Compatibility classes: `BACKWARD_COMPATIBLE`, `DEPRECATED`, `BREAKING_CHANGE`.

A protocol upgrade does not automatically imply an API breaking change.
