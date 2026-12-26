Prepared for counsel review. Not legal advice. Contains no legal conclusions.

# Custody and withdrawal gates

Topic id: `custody-withdrawal-gates`
ADR references: `ADR-0052`, `ADR-0048`
Live capabilities: `skyrey-custody-live`

## Questions for counsel

1. What custody and travel-rule obligations attach to live SkyRey custody once skyrey-custody-live is activatable?
2. How do withdrawal gates interact with Kernel ALLOW/BLOCK for customer funds?

## Facts (engineering description only)

### custody-capability

skyrey-custody-live is CUSTOMER_FUNDS and LICENSE_REQUIRED with no adapter files declared in the committed registry.

Sources:
- `packages/config/src/live-capabilities.ts:267` — skyrey-custody-live row
- `packages/custody/package.json:1` — Custody package owner (simulation adapters under src/provider-candidate)

## Controls and tests

### no-blind-resubmit

Custody range invariant NO_BLIND_WITHDRAWAL_RESUBMISSION documented in assurance catalog.

- `docs/assurance/security-invariants.md:20` — NO_BLIND_WITHDRAWAL_RESUBMISSION

Test-run digest (listed tests, content hashes): `db21e64ff172927ad4fa85c56779cb5dee25aebee7cd89a018763eb845c43276`

## Parameters (legal review state)

- **custody-licence-reference** (`RESEARCH_REQUIRED`): Licence reference required before skyrey-custody-live may appear in SUNREY_LIVE_CAPABILITIES.
- `packages/config/src/live-capabilities.ts:332` — liveCapabilityBlocker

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