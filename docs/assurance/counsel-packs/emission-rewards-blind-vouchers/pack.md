Prepared for counsel review. Not legal advice. Contains no legal conclusions.

# Emission, rewards, and blind vouchers

Topic id: `emission-rewards-blind-vouchers`
ADR references: `ADR-0052`, `ADR-0055`
Live capabilities: `skyrey-native-asset-mainnet`

## Questions for counsel

1. How should blind reward vouchers and WISE epoch emission be characterised for tax and payments regulation?
2. What disclosures are required when participation tokens (RFC 9474) are used without linking ballots to rewards?

## Facts (engineering description only)

### wise-emission

SkyRey enters circulation only via work-indexed EMIT_EPOCH per ADR-0052; civic measures cannot drive amounts (I1).

Sources:
- `docs/architecture/adr/ADR-0052-skyrey-third-native-asset.md:107` — Issuance — work-indexed emission
- `packages/civic-integrity/src/privacy/README.md:1` — Privacy plane overview

## Controls and tests

### blind-voucher-tests

Blind voucher and redemption paths tested without person–reward linkage.

- `packages/civic-integrity/tests/wave7-blind-vouchers.test.ts:1` — Wave 7 blind voucher tests

Automated tests:
- `packages/civic-integrity/tests/wave7-blind-vouchers.test.ts`
- `packages/civic-integrity/tests/wave7-voucher-redemption.test.ts`

Test-run digest (listed tests, content hashes): `d0d311034f3d5618437ae117d3b75d13cdf948b73a3df122e80c931eb9f20f1e`

## Parameters (legal review state)

- **dp-epsilon-limits** (`RESEARCH_REQUIRED`): DP budget ε limits for published civic aggregates.
- `packages/civic-integrity/src/privacy/params.ts:1` — SkyRey privacy DP parameter set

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