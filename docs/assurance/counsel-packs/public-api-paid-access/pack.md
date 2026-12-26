Prepared for counsel review. Not legal advice. Contains no legal conclusions.

# Public API paid access

Topic id: `public-api-paid-access`
ADR references: `ADR-0057`
Live capabilities: `skyrey-integrity-api-paid-access`

## Questions for counsel

1. What consumer-protection and data-licence terms apply to paid /v1/integrity access?
2. May measure or lens outputs be sold while PUBLICATION_ENABLED is false?

## Facts (engineering description only)

### paid-capability

skyrey-integrity-api-paid-access is CUSTOMER_FUNDS, LICENSE_REQUIRED, with no live adapters in registry.

Sources:
- `packages/config/src/live-capabilities.ts:290` — integrity API capability
- `packages/civic-integrity/src/api/auth.ts:111` — Paid access checks live capability

## Controls and tests

### api-conformance

Strict civic API conformance harness for integrity and verification routes.

- `tests/conformance/civic-api/run.mjs:1` — Conformance runner

Automated tests:
- `packages/civic-integrity/tests/wave9-integrity-api.test.ts`

Test-run digest (listed tests, content hashes): `c038ada12980b0ec2e712d961b84c61f2e03a3fd603f8d063824607627611e98`

## Parameters (legal review state)

- **api-rate-tiers** (`RESEARCH_REQUIRED`): Commercial rate tiers for integrity API (not fixed in code).
- `docs/architecture/SKYREY_WAVE9_API_PLATFORM.md:1` — API platform doc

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