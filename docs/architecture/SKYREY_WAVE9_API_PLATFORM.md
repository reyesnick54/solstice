# SkyRey Wave 9 — Civic API platform exit

**Status:** Wave 9 API platform complete in simulation (fixture-backed).
**Legal review:** `RESEARCH_REQUIRED` throughout. Nothing here is `CONFIRMED_BY_COUNSEL`.
**ADR:** [ADR-0057](adr/ADR-0057-skyrey-civic-api-platform.md)

## One surface

The Civic Integrity Protocol has exactly one HTTP surface. Earlier parallel runs left duplicate
surfaces (`/api/v1/civic/*`, `/api/v1/civic-verifier/*`, `/api/v1/skyrey/verification`, stub
`/v1/civic/*` gateway routes and a second envelope); those were removed in the Wave 9 rectification.

| Surface | Spec | Served from |
| --- | --- | --- |
| Integrity API (`/v1/integrity/*`) | `api/sunrey-integrity-v1.openapi.yaml` | `services/api/src/civic-integrity-routes.ts` → `packages/civic-integrity/src/integrity-read`, `src/api` |
| Verification API (`/v1/verification/*`) | `api/sunrey-verification-v1.openapi.yaml` | `services/api/src/civic-verification-routes.ts` → `src/api/verification` |
| Event streams (`GET /v1/integrity/events`) | `api/sunrey-civic-events-v1.asyncapi.yaml` | `src/api/events` (SSE, `format=json` replay) |
| SkyRey chain reads (`/v1/skyrey/*`) | `api/sunrey-chain-v1.openapi.yaml` | chain gateway / RPC (`src/api/skyrey-chain.ts`) |

Generated reference: `docs/api/civic/reference.md` (`npm run generate:sunrey-api-reference`).
Guides: `docs/api/civic/guides/`.

## Envelope and errors (P9.1)

Every Integrity and Verification 2xx body, and every event, is a `cip.api_envelope.v1` envelope
(`api/components/cip-envelope-v1.schema.json`). Errors are `{ "error": { code, message, retryable,
details? } }` with the closed code list in `api/README.md`; service-layer errors are mapped to this
shape at the HTTP layer. SkyRey chain reads keep the chain RPC state envelope because the Rust
consensus RPC does not compute civic digests (ADR-0057).

## Access

| Need | Credential |
| --- | --- |
| Public reads | none |
| As-of export (`/v1/integrity/export`) | developer scope `civic:export` |
| Event replay deeper than the last 1000 events | developer scope `civic:stream` |
| Rebuttal (right of reply, I7) | Ed25519 signature by a registered subject representative: keys added with two distinct approvals and a domain-control proof, revocable, ±300 s window, one-use signatures |
| Challenge | developer key with the challenge scope, plus a bond |
| Verification API | `Authorization: VerifierSession <bearer>` from a per-epoch participation token |

## Privacy (verifier traffic)

- Verifier routes do not log or rate-limit by IP, user agent or any cross-epoch identifier
  (`services/api/src/civic-verification-http.test.ts`).
- Every public body is scanned for identity-linkage fields (I3) before it leaves the handler.
- Epoch participation counts in events are released with differential privacy.
- Residual risk: a network observer still sees which IP talks to the Verification API (OHTTP relays
  are planned, not in Wave 9).

## Independent verification (P9.8)

- `@solstice/civic-integrity/verifiers`: `verifyInclusion`, `verifyEnvelope`, `rebuildAsOf`,
  `replayGate` (public level), `replayMeasure`, `verifyEmission`.
- `sunrey-verify` CLI (`packages/civic-integrity/bin/sunrey-verify.mjs`), offline only.
- `@solstice/sunrey-sdk/civic`: typed Integrity, Verification and SkyRey clients that verify every
  envelope.
- Rust `sunrey_sdk::civic_verify` and the explorer's WebCrypto verifier: second and third
  implementations, all checked against `api/sunrey-civic-verifier-vectors-v1.json`.

## Explorer (P9.9)

`packages/sunrey-explorer/src/civic.ts` and `apps/explorer/civic.js`: alphabetical institution
directory (no measure fields), claim pages with an in-browser Verify button, inclusion checker,
verification epochs, and board/lens pages in development builds only. No measure pages in any build.
Strict CSP on every explorer response.

## Conformance (P9.10)

```bash
npm run conformance:civic-api
```

Runs against the routes `services/api` mounts and the published specs: coverage both ways, envelope
digests, error shape, I1/I3/I4 probes, `PUBLICATION_DISABLED` outside simulation/sandbox, AsyncAPI
channels, SkyRey reads. Any failed check fails the run. Report:
`tests/conformance/civic-api/latest-report.json`; also run by `tests/cip-wave9-civic-api-conformance.test.ts`.

## Known limits

- The right-of-reply service keeps its own simulation store, seeded with a separate fixture claim;
  it is not yet joined to the integrity-read catalog.
- `PUBLICATION_ENABLED` remains `false`; measures are unpublished simulation/sandbox output only.
- Testnet verification parameter release gate still blocked; fixture participation tokens only.
- No testimony vault (Wave 10).
- Live source connectors remain `LICENSE_REQUIRED`.

Wave 11 closure: [SKYREY_COMPLETION_REPORT.md](./SKYREY_COMPLETION_REPORT.md).
