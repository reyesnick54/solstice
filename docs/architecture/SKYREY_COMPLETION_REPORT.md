# SkyRey / CIP completion report (Waves 0–11)

**Date:** 26 December 2026 (updated by the Wave 11 reconciliation)  
**Posture:** `ENVIRONMENT=simulation`; all six SkyRey live capabilities `LICENSE_REQUIRED` with no licence reference; `PUBLICATION_ENABLED=false`; `TESTIMONY_VAULT_ENABLED=false`.  
**This report activates nothing, confirms no regulatory position and claims no external audit.** Formal results are model checked within stated bounds; fuzz results read "no failure found in N cases with seed S".

## What Waves 0–11 built, by layer

| Layer | What | Main files |
| --- | --- | --- |
| **L0** inputs | Source admission, snapshots, testimony intake; canonical codec and domain tags | `packages/civic-integrity/src/sources`, `src/evidence/snapshot.ts`, `src/codec`, `src/testimony/intake*` |
| **L1** Civic Evidence Graph | Bitemporal, append-only graph; institution subjects only | `src/graph`, `src/subjects.ts`, `src/graph/denylist.ts` |
| **L2** Claim Engine | AI proposals through ai-runtime prompt boundaries; never decides | `src/claim-engine` |
| **L3** verification | Assignment, commit-reveal ballots, Proof-of-Bridged-Verification gate, epoch roots, right of reply | `src/verification`, `src/gate`, `src/api/integrity/post-rebuttal.ts` |
| **L4** measures and lenses | C2G measures and lenses; publication off | `src/measures` (ADR-0056) |
| **L5** chain anchoring and SkyRey economy | EvidenceAnchor civic purposes, settlement anchors, WISE emission, `EMIT_EPOCH`, voucher redemption, custody gates | `packages/sunrey-chain/src/skyrey`, `src/native-assets`, `rust/crates/native-assets` (ADR-0052) |
| **L6** products | Integrity and Verification APIs, event streams, explorer, independent verifiers (TypeScript, browser, Rust), testnet Exchange markets | `services/api`, `src/api`, `src/verifiers`, `packages/sunrey-explorer/src/civic.ts`, `packages/sunrey-sdk`, `packages/sunrey-exchange` (ADR-0057) |
| **L7** privacy plane | RFC 9474 participation tokens and blind vouchers, exact discrete-Laplace DP with a lifetime budget, operator-sealed state | `src/privacy` (ADR-0055) |
| **L8** Threshold Testimony Vault | Partner intake, AES-GCM with key commitment, Shamir 3-of-5, share renewal, RFC 9162 log, quorum aggregation, DP releases, retention; switched off | `src/testimony`, `packages/security/src/shamir*` (ADR-0058) |

Wave 11 added assurance only: see `packages/civic-integrity/README.md` (Wave 11 table) for where each part lives.

## Where each invariant is enforced, and what checks it

| ID | Enforced by | Checked by |
| --- | --- | --- |
| **I1** measures never reach money | linter rules `cip-i1-*` in `tools/architectural-linter/src/skyrey-constitution.ts`; score-blind API paths | `tests/cip-invariant-i1-no-measure-to-money.test.ts`, `packages/civic-integrity/tests/wave8-score-firewall.test.ts`, formal model `SCORE_BLINDNESS_I1` |
| **I2** institutions only | `src/subjects.ts`, `src/graph/denylist.ts`, linter `cip-i2-*` | `packages/civic-integrity/src/graph/graph.test.ts` |
| **I3** no identity–ballot or identity–reward link | pseudonymous credentials, nullifiers, blind vouchers; linter `cip-i3-*` | `packages/civic-integrity/tests/wave7-linkability.test.ts`, `wave7-nullifiers.test.ts`, the P11.6 re-identification suite (no formal model) |
| **I4** no ranking | I4 query and response guards in `src/api/i4-guard.ts` | `packages/civic-integrity/tests/wave9-integrity-api.test.ts`, fuzz target `civic.api.i4_query_guard` |
| **I5** AI proposes, gate decides | `GateDecision` constructible only in `src/gate`; linter `cip-i5-*` | `packages/civic-integrity/src/architecture-guards.test.ts`, `src/claim-engine/isolation.test.ts`, `tests/wave6-gate.test.ts`, formal model `CIVIC_CLAIM_STATUS` |
| **I6** append-only and reproducible | append-only graph, evidence rebuild, `rebuildAsOf` | `packages/civic-integrity/tests/wave4-evidence-rebuild.test.ts`, `wave4-evidence-determinism.test.ts`, `tests/skyrey-disaster-recovery.test.ts` |
| **I7** right of reply | rebuttals go through the same gate | `packages/civic-integrity/tests/wave9-right-of-reply.test.ts`, formal model `CIVIC_CLAIM_STATUS` (every rebuttal reaches a gate decision) |

## Simulation, testnet and locked

| Surface | Mode | Capability / switch |
| --- | --- | --- |
| CIP domain logic and APIs | simulation fixtures | `skyrey-civic-source-connectors` LICENSE_REQUIRED |
| SkyRey emission, anchors, vouchers | testnet | `skyrey-native-asset-mainnet` LICENSE_REQUIRED |
| SkyRey Exchange markets | testnet rehearsal | `skyrey-exchange-live-trading` LICENSE_REQUIRED |
| Custody and withdrawals | simulation | `skyrey-custody-live` LICENSE_REQUIRED |
| Paid Integrity API access | locked | `skyrey-integrity-api-paid-access` LICENSE_REQUIRED |
| Measures publication | locked | `PUBLICATION_ENABLED=false` |
| Testimony vault | locked | `skyrey-testimony-vault` LICENSE_REQUIRED; `TESTIMONY_VAULT_ENABLED=false` |

Activation of any capability now needs the P11.7 state machine as well as the existing flags and
`SUNREY_LIVE_AUTHORIZED_BY`: recorded evidence (licence reference, counsel pack, audit package with no
open critical or high finding, a GO report), distinct human approvals by role, and a 72-hour time lock.
The production approver directory is empty and the production evidence binding is NO_GO, so nothing in
this repository can reach ACTIVE. A record written straight into the production store as ACTIVE is
ignored unless its evidence and approvals verify.

## Go / no-go

`npm run skyrey:go-no-go` writes `docs/assurance/skyrey-go-no-go-latest.json`. The decision is **NO_GO**.
Every metric is computed from SIMULATION data, which can never count as MET for the decision (brigading
resistance is a simulation by definition and is MET). Metrics with no real data: de-anonymisation
incidents, status reversal rate, verifier calibration, bridging health (the reference fixture has no
corroborations, so it reads NO_DATA), extraction quality, coverage (3 fixture jurisdictions of 50),
due process, and institutional demand (no recorded contracts).

## Findings and risks

`docs/assurance/skyrey-findings.json` (checked by `npm run check:skyrey-findings`) holds every finding
from this build. Open items include:

- **SKY-F-021 (HIGH, open):** testimony quorum aggregation runs in one process; production needs
  custodian-held secure enclaves or MPC. It blocks EVIDENCE_ASSEMBLED.
- **SKY-F-023 (MEDIUM, open):** the P11.7 gate also blocks the nine ACTIVATABLE company-treasury
  capabilities (HELIOS venues and data, internal hosted AI, Nium and Airwallex team payouts); whether
  they keep their earlier gate is an executive decision.
- **SKY-F-020, -022, -024, -025, -030:** right-of-reply store, out-of-order merges, three unmeasured
  performance targets, primitives without a linked known-answer test, and no independent audit yet.

## Outside work still needed before anything goes live

- Counsel opinions and a regulator route for the SkyRey asset and the Exchange
- The CIP hosting entity and the methodology board
- Personhood issuers, documentation partners and five independent testimony custodians
- An independent cryptography audit and penetration test (start from `docs/assurance/skyrey-audit-package/`)
- A data-protection impact assessment
- At least three paying design partners
- The multi-approval activation itself, by named humans

The engineering that this outside work unlocks (for example the custodians' enclave or MPC runtime,
and live source connectors once licensed) also remains.

## How to rerun everything

```bash
npm run skyrey:qualify            # every check, in order; stops at the first failure
npm run skyrey:qualify:extended   # adds FUZZ_EXTENDED, test:formal-extended and PERF_FULL
npm run check:skyrey-threats
npm run check:skyrey-findings
npm run test:fuzz-smoke
npm run test:formal-smoke
npm run skyrey:perf-smoke
npm run skyrey:dr-drill
npm run skyrey:go-no-go
npm run skyrey:counsel-packs
npm run skyrey:audit-package
npm run skyrey:capability-state-proof
```

The qualification report is written to `docs/assurance/skyrey-qualification-latest.json` (schema
`sunrey.skyrey.qualification.v1`; the digest excludes `runMetadata`). CI runs `skyrey:qualify` in the
main full-regression job and the extended profile weekly.

Related: [SKYREY_WAVE7_PRIVACY.md](./SKYREY_WAVE7_PRIVACY.md), [SKYREY_WAVE8_MEASURES.md](./SKYREY_WAVE8_MEASURES.md), [SKYREY_WAVE9_API_PLATFORM.md](./SKYREY_WAVE9_API_PLATFORM.md), [SKYREY_WAVE10_TESTIMONY_VAULT.md](./SKYREY_WAVE10_TESTIMONY_VAULT.md), [threat model](./threat-models/SKYREY_CIP_THREAT_MODEL.md), [findings](../assurance/skyrey-findings.json), [performance](../assurance/skyrey-performance.md), [formal models](../assurance/skyrey-formal-models.md).
