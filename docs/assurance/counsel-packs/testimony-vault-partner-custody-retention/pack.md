Prepared for counsel review. Not legal advice. Contains no legal conclusions.

# Testimony vault: partner intake, cross-border key custody, retention and holds

Topic id: `testimony-vault-partner-custody-retention`
ADR references: `ADR-0058`
Live capabilities: `skyrey-testimony-vault`

## Questions for counsel

1. What cross-border data-transfer mechanisms apply to Shamir custodian shares for testimony envelopes?
2. What retention and legal-hold processes apply when partners submit hash-only commitments?
3. Under what conditions may legalReviewState advance beyond RESEARCH_REQUIRED for testimony activation?

## Facts (engineering description only)

### vault-disabled

TESTIMONY_VAULT_ENABLED is false; assertTestimonyVaultUsable gates simulation-only paths.

Sources:
- `packages/civic-integrity/src/testimony/flags.ts:9` — TESTIMONY_VAULT_ENABLED
- `packages/civic-integrity/src/testimony/capability.ts:27` — assertTestimonyVaultUsable

### threat-model

STRIDE threat model T1–T10 documents partner compromise and metadata leakage residual risks.

Sources:
- `docs/architecture/threat-models/SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md:1` — Testimony threat model

## Controls and tests

### prohibited-fields

TESTIMONY_PROHIBITED_FIELDS denylist for logs and public artefacts.

- `packages/civic-integrity/src/testimony/prohibited-fields.ts:37` — TESTIMONY_PROHIBITED_FIELDS

Automated tests:
- `packages/civic-integrity/tests/wave10-foundation.test.ts`

Test-run digest (listed tests, content hashes): `ec598774691ee6ae7ee4aeac3068be5646ec4154197c784e5819d3c700a5729b`

## Parameters (legal review state)

- **custodian-jurisdiction-matrix** (`RESEARCH_REQUIRED`): Five custodian jurisdictions and contractual holds (ADR-0058 activation prerequisites).
- `docs/architecture/adr/ADR-0058-skyrey-threshold-testimony-vault.md:86` — Activation prerequisites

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