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

Public API version: **v1**

Compatibility classes: `BACKWARD_COMPATIBLE`, `DEPRECATED`, `BREAKING_CHANGE`.

A protocol upgrade does not automatically imply an API breaking change.

## Civic Integrity (CIP) Wave 9 conventions

Wave 9 civic HTTP contracts are marked in OpenAPI with `info.x-sunrey-cip-wave9: true`
(for example `sunrey-civic-platform-v1.openapi.yaml`). Every **200** response body on
those files must be `cip.api_envelope.v1`:

| Concern | Location |
| --- | --- |
| TypeScript envelope + digest | `packages/civic-integrity/src/api/envelope.ts` |
| Errors, cursors, `asOf`, Q32, ETag | `packages/civic-integrity/src/api/conventions.ts` |
| JSON Schema | `api/components/cip-envelope-v1.schema.json` |
| Governance | ADR-0057 |

**State block:** responses always include separate `dataState` and `networkState`
(ADR-0053 L6). Non-production SkyRey coin surfaces carry
`testCoinLabel: NON_PRODUCTION_TEST_COINS`.

**Temporal reads:** query parameters `asOf` and `readMode` (`asKnown` | `asPublished`)
map to the envelope `query` block using canonical UTC instants (no local offsets).

**Pagination:** list routes use opaque base64url cursors (`cip.api_cursor.v1`), not
offset pages. Clients must not treat cursor payloads as structured data.

**Fixed point:** Q32 values on the wire are unsigned decimal integer strings (scale
2^32); never JSON floats.

**Caching:** success envelopes include a weak `ETag` (`W/"<envelopeDigest>"`). Servers
may return `304 Not Modified` when `If-None-Match` matches `envelopeDigest`.

**I4:** civic `data` payloads must not include composite ranking fields (`rank`,
`score`, `index`, `civicScore`, `integrityRank`, `countryRank`, etc.). Enforcement:
`assertCipApiPayloadI4Safe`.

**Privacy:** public BFF routes must not expose verifier ballot linkage; OHTTP or
equivalent relays remain `RESEARCH_REQUIRED` per ADR-0057.
