# SkyRey Civic Integrity Protocol — core threat model

**Scope:** Waves 0–9 CIP domain (excluding testimony vault; see
[SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md](./SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md)).

**Method:** STRIDE at package boundaries. Controls are engineering-simulation only
until counsel-gated activation.

## Boundaries

| Boundary | Assets | Owner |
| --- | --- | --- |
| Claim intake → gate | Claim status, gate decisions | `packages/civic-integrity/src/gate` |
| Verification ballots | Commitments, nullifiers | `packages/civic-integrity/src/verification` |
| Privacy plane | Participation tokens, DP budget | `packages/civic-integrity/src/privacy` |
| Measures / lenses | C2G outputs (not coin inputs) | `packages/civic-integrity/src/measures` |
| API surface | `/v1/integrity`, `/v1/verification` | `services/api`, `src/api` |

## Adversaries (summary)

| ID | Goal | Primary control | Test anchor |
| --- | --- | --- | --- |
| CIP-A1 | Link person to ballot or reward (I3) | Nullifiers, no identity fields in ballot store | `packages/civic-integrity/tests/wave7-linkability.test.ts` |
| CIP-A2 | Mint SkyRey from civic scores (I1) | Score blindness linter + emission isolation | `tests/cip-invariant-i1-no-measure-to-money.test.ts` |
| CIP-A3 | Bypass gate to change claim status (I5) | `GateDecision` constructor isolation | `packages/civic-integrity/src/architecture-guards.test.ts` |
| CIP-A4 | Person as subject (I2) | Subject taxonomy + denylist | `packages/civic-integrity/src/graph/graph.test.ts` |
| CIP-A5 | Rewrite history (I6) | Append-only graph + evidence rebuild | `packages/civic-integrity/tests/wave4-evidence-rebuild.test.ts` |
| CIP-A6 | Deny right of reply (I7) | Same gate path for reply claims | `packages/civic-integrity/tests/wave9-right-of-reply.test.ts` |

## Planned test coverage gate

`npm run check:skyrey-threats` maps each **Test anchor** path in this document and the
testimony vault threat model to a repository file. Missing files are release blockers
unless listed in `docs/assurance/skyrey-remediation-tracker.json` with status
`ACCEPTED_RISK`.