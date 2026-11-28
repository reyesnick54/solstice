# SFF3-005 — ATLAS Institutional Integration Gateway

ATLAS (Adaptive Trusted Ledger & Atomic Settlement) is the canonical
institution-facing integration layer for SunRey. It extends the Chunk 91
provider runtime at `packages/sunrey-chain/src/atlas`.

## Scope

- Institutional registry and capability manifests
- `InstitutionalBankingAdapter` port
- Institution authentication via `SecretReference` only
- Tenant isolation per `institutionId`
- Reliability controls: timeout, circuit breaker, rate limit, idempotency
- Bank simulator with two fixture institutions (`inst:sim-bank-north`, `inst:sim-bank-south`)
- Evidence Vault sealing for institution-sourced reads
- Internal Platform API routes under `/internal/v1/atlas/*`

## Non-goals

- No live bank connectivity (`ATLAS_LIVE_CONNECTIVITY_ENABLED` is `false`)
- No canonical ledger mutation
- No Execution Authority issuance
- Onboarding does not activate live capabilities

## Operator surfaces

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/internal/v1/atlas/institutions` | List registered institutions |
| POST | `/internal/v1/atlas/institutions` | Onboard institution (simulation) |
| POST | `/internal/v1/atlas/institutions/:institutionId/qualify` | Qualify for simulation |
| GET | `/internal/v1/atlas/institutions/:institutionId/accounts/:accountId/balance` | Read institution balance |

All routes require internal operator authentication.

## Harness

```bash
node --experimental-strip-types --disable-warning=ExperimentalWarning \
  --test packages/sunrey-chain/src/atlas/atlas.test.ts
```