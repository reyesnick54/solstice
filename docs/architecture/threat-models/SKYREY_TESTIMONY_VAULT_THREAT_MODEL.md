# SkyRey testimony vault — threat model (Wave 10)

**Legal review state:** RESEARCH_REQUIRED — not a legal opinion  
**ADR:** [ADR-0058](../adr/ADR-0058-skyrey-threshold-testimony-vault.md)

## Assets

| Asset | Location | Sensitivity |
| --- | --- | --- |
| Partner ciphertext | Custodian shards + vault metadata | HIGH |
| Data encryption keys | Shamir shares across custodians | CRITICAL |
| Witness tokens | Inside plaintext only | HIGH |
| Public commitments | Chain anchor (hash only) | PUBLIC |

## Trust boundaries

- **Partner seal** — partner HSM or simulation fixture; plaintext never logs at SunRey edge.
- **Custodian set** — independent jurisdictions; threshold 3-of-5 for combine.
- **Aggregation runtime** — sole module allowed to open plaintext for counting.
- **Score-blind coin plane** — must not import testimony plaintext or measures from testimony.

## Threats (selected)

| ID | Threat | Mitigation (engineering) | Residual |
| --- | --- | --- | --- |
| TV-T1 | Operator reads plaintext at rest | Encryption + key commitment; no plaintext column | Insider with DEK |
| TV-T2 | Compelled single-custodian disclosure | Shamir 3-of-5 | Legal compulsion of quorum |
| TV-T3 | Sparse count re-identification | Policy minimum cell size; DP in P10.7 | Small-N domains |
| TV-T4 | Measure/score leakage into issuance | Linter `cip-testimony-score-blind-import` | Integration mistakes |
| TV-T5 | Anchor carries PII | Hash-only `TestimonyCommitmentV1` | Off-chain metadata mishandling |

## Out of scope (Wave 10)

Production HSM, live partner connectors, counsel-approved retention schedule, and
activated DP release (P10.7).