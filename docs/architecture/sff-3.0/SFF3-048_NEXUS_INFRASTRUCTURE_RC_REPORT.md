# SFF3-048 NEXUS Infrastructure Release Candidate — engineering report

Generate the live report in CI via `buildNexusInfrastructureReleaseCandidateReadinessReport(repoRoot)`.

## Distinctions

| Class | Examples |
|-------|----------|
| Implemented functionality | Protocol spec, SDK, governance registry, relay toolkit |
| Runtime-verified | 15-step integrated sandbox e2e |
| Simulation-only | MLS profile, relay transport, three-node mesh |
| Cryptographic library support | Node `crypto` AEAD + domain-separated PEI commitments (not RFC 9420 MLS) |
| Measured performance | `runNexusReleaseCandidateBenchmarks` |
| Decentralization dependencies | Independent operator fleet not deployed |
| Independent security audit | Required before production relay network |
| Regulatory / operational | Kernel and counsel confirmation for live economic execution |

Record the release SHA from `resolveRepositoryReleaseSha` on merge.