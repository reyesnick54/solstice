# ADR-0057 — SkyRey civic API platform (Wave 9)

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED  
**Implementation status:** PARTIAL  
**Production activation:** NOT_ALLOWED

## Decision

Wave 9 exposes read-mostly Civic Integrity Protocol (CIP) and SkyRey protocol state through versioned public APIs.

### Surfaces

| Surface | Served from | Scope |
| --- | --- | --- |
| Integrity API | `services/api` (`/api/v1/integrity/...`) | Institutions, claims, graph as-of, exports |
| Verification API | `services/api` (`/api/v1/verification/...`) | Epoch pseudonym traffic only (I3) |
| SkyRey chain data | `packages/sunrey-sdk/src/gateway/server.ts`, `packages/sunrey-chain/rust/crates/rpc` | Supply, epochs, anchors, markets |
| Event streams | `GET /v1/events` SSE + AsyncAPI | Civic and SkyRey projections |

Domain handlers live in `packages/civic-integrity/src/api` (transport-free). Routes parse, authenticate, rate-limit, and call handlers.

### Envelope

All Wave 9 HTTP JSON bodies use `cip.api_envelope.v1` (`packages/civic-integrity/src/api/envelope.ts`, schema `api/components/cip-envelope-v1.schema.json`). Clients may recompute `envelopeDigest` (`sunrey/civic/api_envelope/v1`).

### Privacy

Verifier endpoints never persist IP, user agent, account id, or cross-epoch correlators. Residual risk: network observers see client IPs — mitigated in a later wave by Oblivious HTTP relays (RFC 9458), not implemented here.

### Ranking

No endpoint may sort, rank, filter, or compare subjects by measure values (I4). Measure responses carry `NOT_A_RANKING` while `PUBLICATION_ENABLED` is false.

## Status

ACCEPTED_FOR_ENGINEERING for simulation and testnet scaffolding only.