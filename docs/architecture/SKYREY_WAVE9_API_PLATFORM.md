# SkyRey Wave 9 — Civic API platform exit

**Status:** Wave 9 API platform (fixture-backed simulation).  
**Legal review:** `RESEARCH_REQUIRED` throughout.

## Surfaces and specifications

| Surface | Spec | Runtime |
| --- | --- | --- |
| Civic record & measures (unpublished) | `api/sunrey-civic-v1.openapi.yaml` | `services/api` routes under `/api/v1/civic/*` |
| Verifier plane | `api/sunrey-civic-verifier-v1.openapi.yaml` (+ civic OpenAPI paths) | `/api/v1/civic-verifier/*`, endpoint class `civic-verifier` |
| Chain civic summaries | `packages/sunrey-sdk/src/gateway/server.ts` | `GET /v1/civic/evidence-anchors`, `GET /v1/civic/skyrey/supply` |
| Domain handlers | `packages/civic-integrity/src/api` | Transport-free; HTTP adapter in `http-adapter.ts` |

Reference generation: `packages/sunrey-sdk/src/generate-reference.ts` (includes `docs/api/civic/` when run).

## Access classes (developer key fixtures)

| Scope | Fixture key `X-SunRey-Developer-Key` | Effect |
| --- | --- | --- |
| `CIVIC_PUBLIC_READ` | _(default)_ | Public read endpoints |
| `CIVIC_INSTITUTION_WRITE` | `civic-institution` | Right-of-reply intake |
| `CIVIC_VERIFIER` | `civic-verifier` | Verifier plane |
| `CIVIC_PAID_DATA` | `civic-paid` | Licensed measure rows (`LICENSE_REQUIRED` otherwise) |

## Privacy measures (verifier traffic)

- Verifier routes use endpoint class `civic-verifier`; rate limits key only on epoch pseudonym material, not IP or user agent (`services/api/src/rate-limit.ts`).
- Public responses scanned with `scanPublicCivicJson` (I3).
- Residual risks: no OHTTP relay yet; development keys are not production authentication; fixture participation tokens only.

## Conformance

```bash
npm run conformance:civic-api
```

Latest report digest (CI fixture run): `08a89824416b8d57c31a62a2d0da2b9bf90ecd22800978aea3d1cca3184c8506` (`tests/conformance/civic-api/latest-report.json`).

## Known limits

- Testnet verification parameter release gate still blocked.
- `PUBLICATION_ENABLED` remains `false`; measures return unpublished sandbox/simulation output only.
- No testimony vault (Wave 10).
- No counsel review (`CONFIRMED_BY_COUNSEL` not used).
- Live source connectors remain `LICENSE_REQUIRED`.