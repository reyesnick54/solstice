# SkyRey / CIP engineering completion report (Waves 0–11)

**Date:** 2026-12-26  
**Repository posture:** `ENVIRONMENT=simulation`; all SkyRey live capabilities `LICENSE_REQUIRED`; `PUBLICATION_ENABLED=false`; `TESTIMONY_VAULT_ENABLED=false`.  
**This document does not activate production, counsel-confirm regulation, or claim external audit.**

## Layer map (L0–L8)

| Layer | What shipped | Primary locations |
| --- | --- | --- |
| **L0** | Canonical hashing, domain tags, institution subjects | `packages/civic-integrity/src/codec`, `src/subjects.ts`, `src/graph` |
| **L1** | Public-record ontology, source admissions, graph | `src/graph`, `src/sources`, Wave 4 `src/evidence` |
| **L2** | Claim engine proposals (not gate) | `src/claim-engine` |
| **L3** | Verification gate, PoBV, settlement | `src/gate`, `src/verification`, `packages/sunrey-chain/src/skyrey` |
| **L4** | Measures / C2G (publication off) | `src/measures`, ADR-0056 |
| **L5** | SkyRey native asset, WISE emission, testnet Exchange | `packages/sunrey-chain/src/skyrey`, `packages/sunrey-exchange` |
| **L6** | Privacy plane, DP budget, blind vouchers | `src/privacy`, ADR-0055 |
| **L7** | API platform, verifiers, explorer | `src/api`, `services/api`, `packages/sunrey-explorer/src/civic.ts` |
| **L8** | Testimony vault (simulation, off) + Wave 11 assurance | `src/testimony`, `src/assurance`, `scripts/skyrey-qualify.mjs` |

## Invariants I1–I7 (enforcement and checks)

| ID | Enforcement | Tests / models |
| --- | --- | --- |
| **I1** | `skyrey-constitution.ts`, measure import bans | `tests/cip-invariant-i1-no-measure-to-money.test.ts`, `wave8-score-firewall.test.ts` |
| **I2** | `src/subjects.ts`, `graph/denylist.ts` | `graph.test.ts`, linter `cip-i2-*` |
| **I3** | Ballot/reward unlinkability types | `wave7-linkability.test.ts`, `wave7-nullifiers.test.ts` |
| **I4** | No composite ranking fields | `skyrey-constitution.ts`, Wave 8 read models |
| **I5** | `GateDecision` only in `src/gate` | `architecture-guards.test.ts`, `wave6-gate.test.ts` |
| **I6** | Append-only graph + evidence rebuild | `wave4-evidence-rebuild.test.ts`, `wave4-evidence-determinism.test.ts` |
| **I7** | Right of reply API path | `wave9-right-of-reply.test.ts` |

Formal/fuzz assurance for chain economics remains under `packages/sunrey-chain/src/assurance` and `formal/` (model checked within stated bounds only).

## Simulation vs testnet vs locked

| Surface | Mode | Notes |
| --- | --- | --- |
| CIP domain logic | Simulation fixtures | No live civic connectors (`skyrey-civic-source-connectors` → `LICENSE_REQUIRED`) |
| SkyRey chain reads / emission demos | Testnet rehearsal | `npm run demo:skyrey-*`; no mainnet consensus changes |
| Exchange SkyRey markets | Testnet rehearsal | Wave 3 rehearsal libs under `tests/skyrey-wave3-*` |
| Measures publication | **Locked** | `PUBLICATION_ENABLED=false` |
| Testimony vault | **Locked** | `TESTIMONY_VAULT_ENABLED=false`, capability `skyrey-testimony-vault` |
| All six SkyRey live capabilities | **Locked** | `LICENSE_REQUIRED`, `licenseReference: null` |

## Go / no-go (engineering)

Run: `npm run skyrey:go-no-go` after `npm run skyrey:qualify`. Latest artifact: `docs/assurance/skyrey-go-no-go-latest.json`.

Engineering go requires measured metrics (qualification, fuzz smoke, formal smoke, capability lock, open findings). Metrics with **no real data** (design partners, external crypto audit, pentest, DPIA, counsel opinions) remain **NO** until recorded outside the repository.

## Open findings and accepted risks

See `docs/assurance/skyrey-remediation-tracker.json` (`npm run check:skyrey-findings` fails on any `OPEN` finding).

## Outside work before any live SkyRey surface

- Counsel opinions and regulator route for SkyRey asset and Exchange trading
- CIP hosting entity and methodology board governance
- Personhood issuers and documentation partners
- Five independent testimony custodians under contract
- Independent cryptography audit and penetration test
- Data protection impact assessment
- At least three paying design partners
- Multi-approval activation ceremony (no code path in this wave satisfies it)

## How to rerun qualification

```bash
# Smoke (CI default)
npm run skyrey:qualify

# Extended fuzz, formal, perf (weekly schedule)
npm run skyrey:qualify:extended

# Individual artifacts
npm run check:skyrey-threats
npm run check:skyrey-findings
npm run skyrey:audit-package
npm run skyrey:counsel-packs
```

Latest qualification report: `docs/assurance/skyrey-qualification-latest.json` (schema `sunrey.skyrey.qualification.v1`; digest excludes `runMetadata`).

Related: [SKYREY_WAVE7_PRIVACY.md](./SKYREY_WAVE7_PRIVACY.md), [SKYREY_WAVE8_MEASURES.md](./SKYREY_WAVE8_MEASURES.md), [SKYREY_WAVE9_API_PLATFORM.md](./SKYREY_WAVE9_API_PLATFORM.md), [SKYREY_WAVE10_TESTIMONY_VAULT.md](./SKYREY_WAVE10_TESTIMONY_VAULT.md).