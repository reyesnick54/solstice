Prepared for counsel review. Not legal advice. Contains no legal conclusions.

# SkyRey asset classification and transferability

Topic id: `asset-classification-transferability`
ADR references: `ADR-0052`, `ADR-0053`
Live capabilities: `skyrey-native-asset-mainnet`

## Questions for counsel

1. How should SkyRey Coin be classified in target corridors when the public ticker remains NOT_ASSIGNED?
2. What transferability restrictions apply to work-indexed epoch emission (EMIT_EPOCH) versus generic native issue?
3. What licensing is required before mainnet SKYREY_COIN customer transfers (ADR-0052 §3)?
4. How should verifier compensation be treated relative to securities or payment services rules (ADR-0052 unresolved #5)?

## Facts (engineering description only)

### registry-row

SKYREY_COIN is defined as a third protocol-native fungible asset with precision 6 and NOT_ASSIGNED ticker; generic NATIVE_ASSET_ISSUE for SKYREY is refused by consensus design.

Sources:
- `docs/architecture/adr/ADR-0052-skyrey-third-native-asset.md:63` — Registry field table
- `packages/sunrey-chain/src/economics/constitution.ts:1` — Monetary constitution owner (inspect SKYREY policy rows in tree)

### live-gate

Mainnet issuance capability skyrey-native-asset-mainnet is LICENSE_REQUIRED with no licenceReference in the committed registry; ENVIRONMENT/LIVE_* defaults are not flipped by civic code.

Sources:
- `packages/config/src/live-capabilities.ts:245` — skyrey-native-asset-mainnet row

## Controls and tests

### i1-score-firewall

I1 documented: rewards must not reference civic scores or lens outputs.

- `packages/civic-integrity/src/invariants.ts:20` — I1_NO_SCORE_LINKED_REWARDS

Automated tests:
- `packages/civic-integrity/tests/wave8-score-firewall.test.ts`

Test-run digest (listed tests, content hashes): `26d3757e96dbadb6d5e1026fc1109a495851c3ffdc312bb449270e08616aba1d`

## Parameters (legal review state)

- **phi-emission-factor** (`RESEARCH_REQUIRED`): Epoch emission factor φ and cap schedule Cap_e (ADR-0052 unresolved #1).
- `docs/architecture/adr/ADR-0052-skyrey-third-native-asset.md:233` — Unresolved questions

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