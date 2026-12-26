Prepared for counsel review. Not legal advice. Contains no legal conclusions.

# Exchange listing and testnet markets

Topic id: `exchange-listing-testnet-markets`
ADR references: `ADR-0052`, `ADR-0057`
Live capabilities: `skyrey-exchange-live-trading`

## Questions for counsel

1. What market-access and listing rules apply to SkyRey testnet instruments versus live trading?
2. When skyrey-exchange-live-trading is considered, what customer-funds licences must be recorded on the live capability?

## Facts (engineering description only)

### exchange-owner

Canonical exchange listing governance lives in packages/sunrey-exchange; the exchange does not issue coins and enforces no fixed SunRey/MoonRey/SkyRey ratio.

Sources:
- `docs/architecture/adr/ADR-0052-skyrey-third-native-asset.md:87` — Exchange issuance boundary

### testnet-rehearsal

Wave 3 added testnet exchange markets and rehearsal tests; live trading capability remains LICENSE_REQUIRED.

Sources:
- `packages/config/src/live-capabilities.ts:256` — skyrey-exchange-live-trading
- `tests/skyrey-wave3-exchange-rehearsal.test.ts:1` — Testnet rehearsal tests

## Controls and tests

### kernel-trading-policy

Kernel policy pack evaluates SkyRey exchange orders with civic facts.

- `packages/kernel/src/policy/skyrey-civic-policy.test.ts:63` — SkyRey / CIP kernel policy tests

Automated tests:
- `packages/kernel/src/policy/skyrey-civic-policy.test.ts`

Test-run digest (listed tests, content hashes): `a04ef08a0c1de0876371e66b850e9cc1678185c293988819de0675faba1db7a9`

## Parameters (legal review state)

- **listing-corridor-matrix** (`RESEARCH_REQUIRED`): Jurisdiction-specific listing corridors (ADR-0052 unresolved #3).
- `docs/architecture/adr/ADR-0052-skyrey-third-native-asset.md:236` — Listing corridors open item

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