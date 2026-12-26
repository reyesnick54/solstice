# SkyRey go/no-go report (P11.6)

- Decision: **NO_GO**
- Report digest: `3e58b010aaa78c3abedbcb1899def9dcb6a41d809af6980bc1f269990de14f1a`
- Evaluated at (excluded from digest): `2026-12-26T07:50:59.823Z`

## Metrics

| Metric | Status | Provenance | Target | Observed |
| --- | --- | --- | --- | --- |
| de_anonymisation_incidents | MET | SIMULATION | target=0 incidents | incidents=0 (register=0, reid=0) |
| status_reversal_rate | NO_DATA | NO_DATA | target<3% | NO_PRODUCTION_HISTORY |
| verifier_calibration | NOT_MET | SIMULATION | target mean Brier Q32<0.15 (≈64424509/2^32) | meanBrierQ32=5349555782062964736 |
| bridging_health | NOT_MET | SIMULATION | target>80% corroborations meet δ | sharePercent=8.25 |
| brigading_resistance | MET | SIMULATION | target=0 coordinated status changes (≥200 attacks) | attacks=200 statusChanges=0 |
| extraction_quality | MET | TESTNET | target precision>95% | precisionPercent=100 |
| coverage | NOT_MET | TESTNET | target≥50 jurisdictions | jurisdictionsMeetingKappaMin=3 |
| due_process | NO_DATA | NO_DATA | target>90% rebuttals resolved in one cycle | NO_PRODUCTION_REBUTTAL_SLA_FEED |
| institutional_demand | NO_DATA | NO_DATA | target≥3 paying design partners | contractDigests=0 |

## Decision reasons

- de_anonymisation_incidents: status=MET provenance=SIMULATION observed=incidents=0 (register=0, reid=0)
- status_reversal_rate: status=NO_DATA provenance=NO_DATA observed=NO_PRODUCTION_HISTORY
- verifier_calibration: status=NOT_MET provenance=SIMULATION observed=meanBrierQ32=5349555782062964736
- bridging_health: status=NOT_MET provenance=SIMULATION observed=sharePercent=8.25
- extraction_quality: status=MET provenance=TESTNET observed=precisionPercent=100
- coverage: status=NOT_MET provenance=TESTNET observed=jurisdictionsMeetingKappaMin=3
- due_process: status=NO_DATA provenance=NO_DATA observed=NO_PRODUCTION_REBUTTAL_SLA_FEED
- institutional_demand: status=NO_DATA provenance=NO_DATA observed=contractDigests=0

## Deterministic JSON body

```json
fc01c21b30e4ecf19e9a0a8a81368d5bc4eeea4711c5e24ce23e63f09ee7c05d
```

