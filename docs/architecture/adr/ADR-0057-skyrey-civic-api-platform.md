# ADR-0057 — SkyRey Civic API platform (Wave 9)

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** PARTIAL (P9.1 envelope and conventions only)  
**`legalReviewState`:** RESEARCH_REQUIRED  
**Depends on:** ADR-0053, ADR-0055, ADR-0056; `api/README.md`

## Context

Waves 1–8 delivered SkyRey native asset mechanics, CIP graph and claim flow,
verification (Proof-of-Bridged-Verification), privacy plane, and unpublished L4
measures. Wave 9 exposes those artifacts through read-mostly, as-of HTTP and
event surfaces with uniform envelopes, scoped credentials, and privacy rules at
the Verification API edge.

This ADR records platform placement only. It does not add protocol logic,
verification rules, privacy cryptography, measure estimators, or coin emission.

## API surfaces

| Surface | Served from | Role |
| --- | --- | --- |
| **Integrity API** | `services/api` (`RouteDefinition` factories) | Institutional graph, claims, sources, measures (simulation/sandbox only), read models |
| **Verification API** | `services/api` | Epoch-scoped verifier participation; privacy rules below |
| **SkyRey chain data** | `packages/sunrey-sdk/src/gateway/server.ts`, `packages/sunrey-chain/rust/crates/rpc` | Supply, emission, anchors, native-asset reads |
| **Event streams** | SSE `GET /v1/events` per `api/sunrey-events-v1.md` | Versioned civic and SkyRey domain events |

OpenAPI 3.1 definitions live under `api/` (and AsyncAPI for streams). Every
operation is listed before implementation; `npm run check:api` validates specs.

## Layering

Transport-free handlers live in `packages/civic-integrity/src/api`. They accept
typed requests and return typed `cip.api_envelope.v1` envelopes. HTTP routes in
`services/api` and chain gateway/RPC parse, authenticate, rate-limit, and call
handlers only. Routes hold no domain logic.

## Response envelope

All Wave 9 successful JSON bodies use schema `cip.api_envelope.v1`
(`packages/civic-integrity/src/api/envelope.ts`,
`api/components/cip-envelope-v1.schema.json`). Fields include `dataState`,
`networkState`, bitemporal `asOf`/`mode`, `provenance`, `legalReviewState`,
closed `labels`, optional pagination, and `envelopeDigest` (domain-separated
hash over canonical encoding tag `sunrey/civic/api_envelope/v1`). Clients may
treat `envelopeDigest` as the `ETag` value.

`networkState` for SkyRey-tied payloads reuses
`ConsumerSkyreyNetworkState` (`SkyreyTradingProfile`: `simulation` | `testnet` |
`live`) from `packages/kernel/src/policy/skyrey-consumer-gate.ts`; pure civic
records use `NOT_APPLICABLE`.

## Privacy (Verification API)

Verifier endpoints (P9.5+) must not log, store, or rate-limit by IP address,
user agent, account id, or any value that persists across verification epochs.
Only per-epoch participation-token-derived pseudonyms (Wave 7) may identify
traffic at the edge. Responses never echo a verifier pseudonym, nullifier,
ballot, record key, or voucher serial except to the submitting party in the same
request.

**Residual risk:** a network observer can see which client IP talks to the
Verification API. **Planned mitigation (not Wave 9):** Oblivious HTTP relays (RFC
9458) in front of verifier routes.

## Versioning

Public API version **v1**. Compatibility classes match `api/README.md`:
`BACKWARD_COMPATIBLE`, `DEPRECATED`, `BREAKING_CHANGE`.

OpenAPI operations for Wave 9 declare `info.x-cip-wave9: true` (or equivalent
file marker) and must reference the shared envelope schema on HTTP 200 responses.

## No ranking endpoint (I4)

CIP invariant **I4** forbids a SunRey-wide composite ranking of institutional
subjects by measure values. Wave 9 therefore has **no** endpoint that sorts,
filters, or compares subjects by measure output. Measure routes serve
single-subject, domain-scoped, unpublished testnet views only when
`PUBLICATION_ENABLED` is false and the deployment is `SIMULATION` or `SANDBOX`;
every measure envelope includes label `NOT_A_RANKING`.

## Invariants (unchanged)

I1–I7 from ADR-0053 remain in force. Wave 9 APIs are read-mostly witnesses to
protocol state; they do not construct `GateDecision` or change claim status.

## Risks

Mis-labeled `dataState`, premature measure publication, verifier endpoint
metadata leakage, and spec drift without `check:api` envelope enforcement.
Legal and regulatory posture remains `RESEARCH_REQUIRED` for all civic and
SkyRey consumer surfaces.
