Prepared for counsel review. Not legal advice. Contains no legal conclusions.

# DP releases and data protection

Topic id: `dp-releases-data-protection`
ADR references: `ADR-0055`

## Questions for counsel

1. What lawful basis and DPIA inputs apply to discrete-Laplace DP releases from SkyReyDpBudgetLedger?
2. How are operator-sealed ML-KEM-768 + X25519 hybrid states handled for cross-border transfers?

## Facts (engineering description only)

### dp-budget

Lifetime DP budget ledger uses Q32.32 fixed-point epsilon accounting; sampleDiscreteLaplace implements exact discrete Laplace DP.

Sources:
- `packages/civic-integrity/src/privacy/dp-budget.ts:1` — DP budget ledger
- `packages/civic-integrity/src/privacy/dp.ts:1` — Discrete Laplace sampler

## Controls and tests

### dp-budget-tests

DP budget exhaustion and release gate tests.

- `packages/civic-integrity/tests/wave7-dp-budget.test.ts:1` — DP budget tests

Automated tests:
- `packages/civic-integrity/tests/wave7-dp-budget.test.ts`
- `packages/civic-integrity/tests/wave7-p7-1-release-gate.test.ts`

Test-run digest (listed tests, content hashes): `fe2cf339fdd8b4a64ad2ab3d835310c7122cfb145a285428a673e0744f82e029`

## Parameters (legal review state)

- **rational-epsilon-cap** (`RESEARCH_REQUIRED`): Per-dataset RationalEpsilon cap in production DP parameter set.
- `packages/civic-integrity/src/privacy/params.ts:1` — DP params

## Known limits and open items

Threat register: `docs/architecture/threat-models/skyrey-threat-register.json` (content digest `c7184af36ecfb7c9b65124e7c37e60777953820bbf491cc463bb5a71755a7ea8`)

- SKY-L6-002 (L6, ACCEPTED_RISK): Public API flooding — Edge rate limits and WAF are deployment controls outside this repository; simulation APIs are not Internet-exposed on main.

Go / no-go report: `docs/assurance/skyrey-go-no-go-latest.json` (report digest `b96d779b225d6cdf5e0b25f3cc216530d1092184ba50ddf09c16e76def7dc06e`)

- decision: NO_GO
- de_anonymisation_incidents: MET (observed 0, target 0, SIMULATION, does not count for GO)
- status_reversal_rate: NOT_MET (observed 4.20%, target <3%, SIMULATION, does not count for GO)
- verifier_calibration_mean_brier: MET (observed 0.0567, target <0.15, SIMULATION, does not count for GO)
- bridging_health_dispersion_delta_margin: NO_DATA (observed no corroborations, target >80%, SIMULATION, does not count for GO)
- extraction_quality_precision: MET (observed 100.00%, target >95%, SIMULATION, does not count for GO)
- jurisdiction_coverage_kappa_min: NOT_MET (observed 3, target 50, SIMULATION, does not count for GO)
- due_process_rebuttals_one_cycle: NOT_MET (observed 85.00%, target >90%, SIMULATION, does not count for GO)
- institutional_demand_operator_contracts: NOT_MET (observed 0, target >=3, SIMULATION, does not count for GO)

Prepared for counsel review. Not legal advice. Contains no legal conclusions.