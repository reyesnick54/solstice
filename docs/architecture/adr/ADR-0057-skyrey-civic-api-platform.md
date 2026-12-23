# ADR-0057 — SkyRey Civic API platform (Wave 9)

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** PARTIAL (envelope and conventions on `main` branch worktree)  
**`legalReviewState`:** RESEARCH_REQUIRED

## Context

Wave 8 adds L4 measures with plural lenses (ADR-0056). Wave 9 exposes **read-only**
CIP serving surfaces over `services/api` (L6) without turning measures into money
signals (I1) or composite rankings (I4). ADR-0053 requires every civic response to
carry **data state** and **network state** separately.

This ADR records API layering and the canonical response envelope
(`cip.api_envelope.v1`). It does not register live connectors, open production
custody, or activate `SKYREY_COIN` trading.

## Decision — API surfaces and layering

| Surface | Owner | Layer | Notes |
| --- | --- | --- | --- |
| Institutional subjects / graph read models | `packages/civic-integrity` contracts; `services/api` HTTP | L1 | Bitemporal `asOf` + `asKnown` / `asPublished` only |
| Claim proposals (read) | `services/api` | L2 | Gate status via L3; AI proposals never terminal |
| Verification gate outcomes (read) | `services/api` | L3 | Digest-pinned decisions only |
| Measures / lenses / board log (read) | `packages/civic-integrity/src/measures` + API | L4 | Intervals and plural lenses; **no sort by gap** |
| Anchors / roots (read) | `packages/sunrey-explorer`, `services/api` | L5 | Chain commitments; explorer privacy map applies |
| Coin / emission / settlement (read) | `packages/sunrey-chain`, Exchange consumer surfaces | L7 | Score-blind; no measure fields on wire |
| Market / custody (read) | `packages/sunrey-exchange`, `packages/custody` | L8 | Listing governance; not CIP measure APIs |

Forbidden: a second HTTP gateway, a `packages/civic-api`, or civic routes that
mutate ledger, Kernel, or claim status.

## Decision — Response envelope

All Wave 9 CIP OpenAPI operations (`info.x-sunrey-cip-wave9: true`) return
`cip.api_envelope.v1` on **200** responses:

- Typed in `packages/civic-integrity/src/api/envelope.ts`
- JSON Schema: `api/components/cip-envelope-v1.schema.json`
- Digest domain: `sunrey/civic/api_envelope/v1`

Envelope fields include `state` (`dataState`, `networkState`, optional
`testCoinLabel`), `query` (`asOfUtc`, `readMode`), optional `pagination`,
`envelopeDigest`, weak `etag`, and exactly one of `data` or `error`.

## Decision — Conventions

Shared helpers live in `packages/civic-integrity/src/api/conventions.ts`:

- Error taxonomy (`CIP_API_ERROR_*`) with HTTP status mapping
- Opaque list cursors (`cip.api_cursor.v1`, base64url)
- `asOf` / read-mode query parsing (canonical UTC instants)
- Q32 decimal strings for API (no floats)
- Weak ETags over `envelopeDigest`; `If-None-Match` matching

## Privacy and OHTTP (research)

Verifier-facing routes that could reveal ballot linkage must not be served from
the public consumer BFF. Oblivious HTTP (OHTTP) or equivalent relayed access
remains **RESEARCH_REQUIRED** — no production OHTTP relay is registered in Wave 9.
Until counsel and security review, civic measure reads use simulation/testnet
posture only and the explorer privacy map (`packages/sunrey-explorer/src/privacy.ts`).

## Versioning

- HTTP prefix: `/cip/v1/` (distinct from platform `/api/v1` and chain `/v1`)
- Envelope `apiVersion`: `v1`; breaking envelope changes require a new
  `schemaVersion`, not silent field renames
- OpenAPI `info.version` tracks the HTTP contract; compatibility classes follow
  `api/README.md`

## Invariants

- **I1:** Measure or lens payloads in `data` must not be consumable by emission,
  fee, bond, price, or listing code paths (existing score-blindness guards).
- **I4:** API `data` payloads must not expose composite rankings — forbidden
  field names are enforced in `assertCipApiPayloadI4Safe`.
- **I6:** Read APIs are projections over append-only stores; `asOf` replays must
  match store snapshots (P8.9 read models).

## Risks

Counsel has not reviewed public measure publication. OHTTP relay selection is
unresolved. Testnet keys and fixtures only; `PUBLICATION_ENABLED` remains false
until board/operator decision after Wave 9.