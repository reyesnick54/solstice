Prepared for counsel review. Not legal advice. Contains no legal conclusions.

# CIP hosting entity and separation from SunRey regulated entities

Topic id: `cip-hosting-entity-separation`
ADR references: `ADR-0053`, `ADR-0057`
Live capabilities: `skyrey-civic-source-connectors`, `skyrey-integrity-api-paid-access`

## Questions for counsel

1. Which legal entity may operate civic verification APIs and institutional record ingestion?
2. How should CIP data flows be segregated from SunRey customer banking and ledger systems?

## Facts (engineering description only)

### cip-owner

Civic domain logic is owned by packages/civic-integrity; it is not a second ledger, Kernel, or Exchange.

Sources:
- `packages/civic-integrity/README.md:1` — Package charter
- `docs/architecture/adr/ADR-0053-civic-integrity-protocol.md:1` — CIP ADR

### api-surface

Consumer HTTP routes are exposed under /v1/integrity and /v1/verification via the SunRey Platform API orchestration layer only.

Sources:
- `docs/architecture/SKYREY_WAVE9_API_PLATFORM.md:1` — Wave 9 API platform doc

## Controls and tests

### institutional-subjects

Subjects restricted to institutional kinds; person denylist on graph.

- `packages/civic-integrity/src/subjects.ts:1` — Institutional subject types

Automated tests:
- `packages/civic-integrity/tests/wave9-subject-representatives.test.ts`

Test-run digest (listed tests, content hashes): `238622160a1fb565152ec528f5071bba7bf2d09a521a042922636dfb826a78f0`

## Parameters (legal review state)

- **cip-hosting-entity** (`RESEARCH_REQUIRED`): Operating entity for CIP production hosting (not assigned in repository).
- `docs/architecture/adr/ADR-0053-civic-integrity-protocol.md:310` — legalReviewState table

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