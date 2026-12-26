Prepared for counsel review. Not legal advice. Contains no legal conclusions.

# Verifier credentials and personhood issuers

Topic id: `verifier-credentials-personhood-issuers`
ADR references: `ADR-0053`, `ADR-0055`

## Questions for counsel

1. What KYC or personhood standards apply to PoBV verifiers without storing political opinions?
2. How may verifier credentials be revoked while preserving I3 (no ballot–identity link)?

## Facts (engineering description only)

### verifier-identity

Proof-of-Bridged-Verification assigns verifiers and records track records without persisting vote content.

Sources:
- `packages/civic-integrity/src/verification/identity.ts:1` — Verifier identity contracts
- `packages/civic-integrity/tests/wave6-verifier-identity.test.ts:1` — Verifier identity tests

## Controls and tests

### gate-exclusive

Only src/gate may construct GateDecision; branded type enforces I5.

- `packages/civic-integrity/src/gate/decision.ts:3` — GateDecision brand

Automated tests:
- `packages/civic-integrity/tests/wave6-gate.test.ts`

Test-run digest (listed tests, content hashes): `65fdbfcdec56a20a5a255fb634fd11aed43cca2f567f43c380837086e93252e3`

## Parameters (legal review state)

- **verifier-bond-schedule** (`RESEARCH_REQUIRED`): Verifier bond and calibration parameters per corridor.
- `packages/civic-integrity/src/verification/params.ts:1` — Verification parameters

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