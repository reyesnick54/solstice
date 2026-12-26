# SkyRey Civic Integrity Protocol — system threat model

**Status:** Engineering pre-audit (simulation posture on `main`). Not external workshop sign-off.  
**Scope:** SkyRey Coin, CIP Waves 0–10 (codec through threshold testimony vault), chain anchoring (`EvidenceAnchor` only), Wave 9 APIs, and Exchange SkyRey surfaces.  
**Method:** STRIDE-style threats mapped to CIP invariants I1–I7, wave exit reports, and executable tests.  
**Machine register:** `packages/civic-integrity/src/assurance/threat-registry.ts`  
**Coverage gate:** `tests/skyrey-threat-coverage.test.ts`

## Assets

| ID | Asset | Owner |
| --- | --- | --- |
| A-CIP-1 | Civic evidence graph and source snapshots | `packages/civic-integrity/src/graph`, `src/evidence` |
| A-CIP-2 | Claim proposals and verification ballots | `src/claim-engine`, `src/verification` |
| A-CIP-3 | Gate decisions and claim status | `src/gate`, `src/status` |
| A-CIP-4 | SkyRey emission / settlement anchors | `packages/sunrey-chain/src/skyrey` |
| A-CIP-5 | Verifier privacy (tokens, vouchers, DP budget) | `src/privacy` |
| A-CIP-6 | Measures and lenses (non-economic) | `src/measures` |
| A-CIP-7 | Integrity / verification API envelopes | `src/api`, `services/api` |
| A-CIP-8 | Testimony ciphertext and Shamir shares | `src/testimony` |

## Invariant-aligned threats

| Invariant | Threat | Primary control | Evidence |
| --- | --- | --- | --- |
| I1 | Score-linked rewards or listing fields | Score-blind emission, linter import bans | `tests/cip-invariant-i1-no-measure-to-money.test.ts` |
| I2 | Person subjects or political fields | Subject taxonomy + denylist | `tools/architectural-linter/src/skyrey-constitution.ts` |
| I3 | Identity linked to ballots/rewards | Pseudonymous verifier credentials, blind vouchers | `packages/civic-integrity/tests/wave7-linkability.test.ts` |
| I4 | Composite country/institution rankings | Forbidden Integrity API query params | `packages/civic-integrity/tests/wave9-integrity-api.test.ts` |
| I5 | AI or engine changes claim status | Proposal-only claim engine; gate isolation | `packages/civic-integrity/src/claim-engine/isolation.test.ts` |
| I6 | Non-reproducible civic state | As-of rebuild + determinism tests | `packages/civic-integrity/tests/wave4-evidence-rebuild.test.ts` |
| I7 | Denied institutional right of reply | Same gate path for replies | `packages/civic-integrity/tests/wave9-right-of-reply.test.ts` |

## Wave compendium

Wave-specific tables remain canonical in each exit report (`SKYREY_WAVE4_EVIDENCE.md` through `SKYREY_WAVE10_TESTIMONY_VAULT.md`). Wave 10 compulsion scenarios **T1–T10** are named in [`SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md`](./SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md) with one executable test file per scenario under `packages/civic-integrity/tests/wave10-threat-t*.test.ts`.

## Regulatory posture

All jurisdictional activation items remain `legalReviewState: RESEARCH_REQUIRED`. Nothing in this document is `CONFIRMED_BY_COUNSEL`. Live SkyRey capabilities stay `LICENSE_REQUIRED` in `packages/config/src/live-capabilities.ts`.

## Maintenance

When adding a control without a test, add a registry row in `threat-registry.ts`, a test (or extend an existing suite), and update the wave or testimony threat table with a `file:line` or test path. Re-run `tests/skyrey-threat-coverage.test.ts`.