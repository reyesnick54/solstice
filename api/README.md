# SunRey public API specifications

Canonical machine-readable definitions for the developer platform.

- `sunrey-chain-v1.openapi.yaml` — chain, accounts, assets, fees, validators, governance, oracles, productive economy, machine economy, interoperability, transactions, events
- `sunrey-exchange-v1.openapi.yaml` — SunRey Exchange v1
- `sunrey-events-v1.md` — versioned event subscriptions and resume
- `sunrey-developer-platform-v1.openapi.yaml` — application registry, credentials, webhooks, sandbox, usage
- `sunrey-consumer-platform-v1.openapi.yaml` — consumer/platform BFF for frontend and Lovable (Phase B)
- `sunrey-webhooks-v1.json` — versioned webhook event and signing schema
- `sunrey-sdk-vectors-v1.json` — cross-language identifiers
- `sunrey-consumer-bff-v1.openapi.yaml` — Consumer BFF / Lovable orchestration API (`/api/v1`), including Phase C payments and recipients. Not the chain `/v1` gateway.
- `sunrey-verification-v1.openapi.yaml` — Civic Proof-of-Bridged-Verification verifier API (`/v1/verification`, VERIFIER class, Wave 9 envelope)
- `sunrey-integrity-v1.openapi.yaml` — SkyRey Civic Integrity Protocol bootstrap, export, claim reads, and due-process filing (`/v1/integrity`)
- `sunrey-civic-events-v1.asyncapi.yaml` — CIP and SkyRey event channels, served at `GET /v1/integrity/events` (SSE; `format=json` replay)
- `sunrey-civic-verifier-vectors-v1.json` — shared vectors for the TypeScript, Rust and browser CIP verifiers
- `components/cip-envelope-v1.schema.json` — the `cip.api_envelope.v1` response envelope

The SkyRey Civic Integrity Protocol has exactly one HTTP surface: `/v1/integrity`, `/v1/verification`
and the `/v1/skyrey` chain reads. See `docs/architecture/SKYREY_WAVE9_API_PLATFORM.md` and
`docs/api/civic/reference.md` (generated).

Public API version: **v1**

Compatibility classes: `BACKWARD_COMPATIBLE`, `DEPRECATED`, `BREAKING_CHANGE`.

A protocol upgrade does not automatically imply an API breaking change.

## SkyRey / CIP Wave 9 conventions (P9.1)

Handlers live in `packages/civic-integrity/src/api`; HTTP routes live in
`services/api` and chain gateway/RPC only. See
[ADR-0057](../docs/architecture/adr/ADR-0057-skyrey-civic-api-platform.md).

### Envelope

Successful Wave 9 JSON responses use schema `cip.api_envelope.v1` —
`api/components/cip-envelope-v1.schema.json`. Implementations:
`packages/civic-integrity/src/api/envelope.ts`. There is no other civic envelope.
SkyRey chain reads (`/v1/skyrey/*`) keep the chain RPC state envelope (ADR-0057). Every Wave 9
OpenAPI file sets `info.x-cip-wave9: true` and references the envelope schema on
HTTP `200` responses. `envelopeDigest` is the `ETag`.

### Errors

Error bodies (non-2xx) are `{ "error": { code, message, retryable, details? } }` with a
closed `code` list: `NOT_FOUND`, `INVALID_REQUEST`, `UNAUTHENTICATED`,
`FORBIDDEN_SCOPE`, `RATE_LIMITED`, `PUBLICATION_DISABLED`, `LICENSE_REQUIRED`,
`CONFLICT`, `NOT_ANCHORED_YET`.

### Reads

- Query parameter `asOf` on every read: omitted means **now**; the served canonical
  UTC instant is echoed in the envelope.
- Bitemporal `mode`: `asKnown` or `asPublished`.

### Pagination

Opaque **base64url** cursors encode the as-of instant and position with an
integrity digest so pages stay stable while data grows (`encodeCipPaginationCursor`
in `packages/civic-integrity/src/api/conventions.ts`).

### Fixed-point wire

`bigint` and Q32 values are **decimal strings** in JSON, never JSON numbers. Q32
values may also include a `ppm` integer field for display (`CipQ32WireValue`).

### Verifying responses

`npm run check:api` parses every YAML spec and enforces the envelope rule. Clients can verify any
response offline: `@solstice/civic-integrity/verifiers`, the `sunrey-verify` CLI
(`packages/civic-integrity/bin/sunrey-verify.mjs`), the Rust `sunrey_sdk::civic_verify` module and
the explorer's in-browser verifier all agree on `sunrey-civic-verifier-vectors-v1.json`.
`npm run conformance:civic-api` checks the mounted routes against these specs.

