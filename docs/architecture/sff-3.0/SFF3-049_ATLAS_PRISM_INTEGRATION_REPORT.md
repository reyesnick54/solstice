# SFF3-049 — ATLAS-PRISM technical integration report

## Executive summary

ATLAS and PRISM operate as **one simulation-qualified institutional financial infrastructure** on `main`. Canonical money, ledger, Kernel, custody, and Exchange authorities are unchanged. SFF3-049 adds binding, orchestration, unified reservation and recovery ownership, cross-domain finality vocabulary, truth audit, readiness reporting, and demonstrations A–D.

## Runtime capabilities (verified)

| Capability | Owner | Status |
|------------|-------|--------|
| InstitutionalSettlementContext | `packages/payments/src/atlas-prism-institutional-release-candidate` | Implemented |
| Unified reservation coordinator | Same | Simulation in-memory |
| Cross-domain finality model | Same | Typed phases |
| ATLAS gateway + PRISM universal rail map | Truth audit + RC constants | Documented composition |
| Ledger Twin evidence (non-authoritative) | `packages/treasury/src/atlas` | Consumed in treasury E2E |
| Evidence-gated spendability + quotations | Treasury RC + PRISM sandbox routes | Integrated in Demo A |
| IMPC institutional policy | `packages/kernel/src/policy/institutional-impc` | Demo A |
| ATLAS conditional settlement + PRISM ESC | Existing owners | Referenced in posture |
| Reconciliation mesh | `packages/sunrey-chain/src/atlas/reconciliation-mesh` | Demo B binding |
| Unified recovery (no duplicate submit) | ATLAS resilience + RC ownership record | Demo D |
| Helios route advisory | `packages/payments/src/prism-route-optimizer` | Demo A |
| Settlement certificates | ATLAS RC | Demo A certificate digest |
| Institutional API contracts | `services/api/src/atlas-prism-integration-routes.ts` | Simulation routes |
| Multi-institution sandbox | Treasury multi-institution simulator | Composed |

## Truth audit highlights

- **ATLAS SFF3-005–018:** Qualified via dedicated tests and canonical owners (see `buildAtlasPrismIntegrationTruthAudit`).
- **PRISM SFF3-019–033:** Qualified via `buildPrismSff3019To030QualificationReport` and SFF3-031/032 extensions.
- **NEXUS SFF3-034–040:** Present on main with tests.
- **NEXUS SFF3-041–048:** **Not declared** on main; integration does not assume merged behavior.

## Unresolved dependencies

1. Production PostgreSQL for unified reservations and recovery stores.
2. Chunk 152 provider-candidate certification for live rails.
3. Chunk 161 operating-scope and counsel-confirmed corridors.
4. NEXUS work packages 041–048 when program continues.
5. Independent security review and production ceremony (Chunks 164–166).

## Future production activation requirements

- `AUTHORIZED_CANDIDATE` / `PRODUCTION_ACTIVE` gates per Chunk 143–166 remain **inactive**.
- No `LIVE_*` flag changes in this chunk.
- Provider MOUs, HSM/KMS configuration, and multi-party launch authorization required before regulated execution.

## Qualification evidence

- `tests/sff3-049-atlas-prism-integration.test.ts`
- `tools/architectural-linter/src/sff3-049-atlas-prism.constitution.test.ts`
- POST `/api/v1/institutional/integration/qualification/e2e` (simulation)

## Demonstrations

| ID | Scenario | Pass criteria |
|----|----------|---------------|
| A | Institutional treasury EUR→USD payment | 14-step path with ASC |
| B | Stablecoin-funded SR purchase | No unauthorized SR issuance |
| C | Programmable deposit claim obligation | Liability reservation tracked |
| D | Provider failure recovery | Single submit; ownership blocks duplicate |