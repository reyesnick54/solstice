# Civic integrity assurance (SkyRey Wave 11)

Civic-specific assurance for SkyRey. It reuses the repository-wide owners instead of copying them:
the SunRey Chain formal registry and harness (`packages/sunrey-chain/src/formal`,
`packages/sunrey-chain/src/assurance`), `docs/assurance/fuzz-targets.md`, and the activation state
machine in `packages/config`. Nothing in this folder can activate a capability.

| Concern | File | Command |
| --- | --- | --- |
| Threat register (L0–L8) | `docs/architecture/threat-models/skyrey-threat-register.json`, `SKYREY_CIP_THREAT_MODEL.md`, `SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md` | `npm run check:skyrey-threats` |
| Fuzz targets and corpus | `fuzz/civic-fuzz.ts`, `fuzz/differential-corpus.ts`, `fuzz/property-sequences.ts`, `cli.ts` | `npm run test:fuzz-smoke`, `npm run skyrey:civic-fuzz -- fuzz-smoke` |
| Formal models | registered in `packages/sunrey-chain/formal/registry/formal-model-registry.json` | `npm run test:formal-smoke` |
| Performance | `performance.ts` | `npm run sunrey-bench -- skyrey --profile PERF_SMOKE` |
| Disaster recovery, reanchoring | `recovery.ts`, `reanchor.ts` | `npm run skyrey:dr-drill` |
| Go/no-go metrics | `go-no-go-metrics.ts`, `go-no-go.ts`, `brigading.ts`, `reidentification.ts` | `npm run skyrey:go-no-go` |
| Counsel packs | `counsel-pack.ts` | `npm run skyrey:counsel-packs` |
| Findings and audit package | `findings.ts`, `audit-package.ts` | `npm run check:skyrey-findings`, `npm run skyrey:audit-package` |
| Capability lock proof | `capability-state-proof.ts` | `npm run skyrey:capability-state-proof` |
| Qualification | `qualify-steps.ts`, `qualification-report.ts`, `canonical-report.ts` | `npm run skyrey:qualify` |

Every report uses canonical JSON and reads its time from the caller, so a rerun on the same commit
gives the same digest. Simulated inputs are labelled `SIMULATION` and never count as MET for go/no-go.
