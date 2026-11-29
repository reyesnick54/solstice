# SFF3-033 — PRISM Infrastructure Release Candidate

**Owner:** `packages/payments/src/prism-infrastructure-release-candidate`  
**Capability:** `sunrey-prism-infrastructure-release-candidate`  
**Reference:** `SFF3-033`

Qualifies the PRISM financial ecosystem for withdrawals, refunds, merchant settlement recovery, and provider failure isolation in **simulation only**. Extends canonical PRISM chunks SFF3-019 through SFF3-030, ATLAS settlement exception recovery (SFF3-014), and the PRISM Liquidity Stress Engine (SFF3-030). Does not activate live regulated connectivity or production execution.

## Components

| Module | Responsibility |
|--------|----------------|
| `types.ts` / `taxonomy.ts` | `RefundAndReturnInstruction`, refund kinds, withdrawal channels |
| `refund-instruction.ts` | Canonical refund instruction builder and validation |
| `source-aware-refund.ts` | Funding-class preserving refund policy |
| `withdrawal-orchestrator.ts` | Consolidated withdrawal routing to canonical authorities |
| `provider-playbooks.ts` | Provider incident playbooks |
| `recovery-orchestration.ts` | Durable recovery actions with reservation protection |
| `operational-controls.ts` | Lawful scoped operational restrictions |
| `customer-transparency.ts` | Customer withdrawal transparency view |
| `recovery-dashboard.ts` | Operational recovery dashboard |
| `truth-audit.ts` | SFF3-019..032 repository truth audit |
| `readiness-report.ts` | Release candidate readiness report with release SHA |
| `e2e-scenario.ts` | Integrated sandbox demonstration |
| `store.ts` | In-memory durable snapshot for restart rehearsal |

## API

| Route | Class | Purpose |
|-------|-------|---------|
| `GET /api/v1/prism/withdrawals/transparency` | Consumer BFF | Customer withdrawal transparency |
| `GET /api/v1/prism/recovery/dashboard` | Operational | Recovery dashboard |
| `GET /api/v1/prism/release-candidate/readiness` | Operational | RC readiness report |
| `GET /api/v1/prism/release-candidate/qualification/e2e` | Operational | Sandbox e2e evidence |
| `GET /api/v1/prism/release-candidate/truth-audit` | Operational | Work-package truth audit |

## Acceptance

- `tests/sff3-033-prism-infrastructure-release-candidate.test.ts`
- `packages/payments/src/prism-infrastructure-release-candidate/prism-infrastructure-rc.test.ts`
- `tools/architectural-linter/src/sff3-033-constitution.test.ts`

Simulation only. Native asset supply is unaffected by funding and withdrawal workflows. Duplicate payments and refunds are prevented through idempotency and query-before-retry discipline.