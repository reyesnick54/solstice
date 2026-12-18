# ReyBeam pre-audit security checklist

**Not legal advice.** Engineering mapping of security and compliance controls to
automated tests and durable evidence. No row authorizes production, live
connectivity, or counsel confirmation.

Related:

- [Auditor handoff](./REYBEAM_AUDITOR_HANDOFF.md)
- [H6 coverage report](../reybeam/H6_COVERAGE_REPORT.md)
- [Regulatory control matrix](../reybeam/regulatory-control-matrix.md)

## How to use this checklist

| Column | Meaning |
| --- | --- |
| **Control** | Invariant or control statement |
| **Implementation** | Canonical code path (`path:line`) |
| **Test evidence** | Suite that must pass on `main` |
| **Document evidence** | Non-code artifact an auditor can read |

Run verification before audit handoff:

```bash
npm run integrity:check
npm run lint:architecture
npm test
npm run typecheck
npm run db:up && npm run db:migrate && npm run test:persistence
```

Wave 5 **master release gate** (synthetic + full-stack): `evaluateReyBeamMasterReleaseGate`
(`packages/reybeam/src/wave5/master-release-gate.ts:124-234`) — see
`packages/reybeam/tests/master-release-gate.test.ts:83-243` and
`packages/reybeam/tests/full-stack.test.ts:430-433`.

## A. Authority and money movement

| ID | Control | Implementation | Test evidence | Document evidence |
| --- | --- | --- | --- | --- |
| A1 | Only `reybeam/wave2/kernel-ledger` may settle | `packages/reybeam/src/settlement/wave2-path.ts:6-105` | `packages/reybeam/tests/master-release-gate.test.ts:118-134` | [Engineering handbook § Offline transfer](../reybeam/ENGINEERING_HANDBOOK.md) |
| A2 | No journal without materialized `ActionIntent` | `packages/reybeam/src/settlement/wave2-path.ts:76-80` | `packages/reybeam/tests/transport-release-gate.test.ts` (non-canonical path cases) | [Gateway and operations](../reybeam/GATEWAY_AND_OPERATIONS.md) |
| A3 | No journal without Kernel `ALLOW` | `packages/reybeam/src/settlement/wave2-path.ts:82-86` | `packages/reybeam/tests/full-stack.test.ts` (Kernel-backed ports) | ADR-0049 |
| A4 | No journal without verified Execution Authority | `packages/reybeam/src/settlement/wave2-path.ts:88-92` | `tests/reybeam-relay-chain-settlement.test.ts` | Constitution § How to change financial state |
| A5 | `HOLD`/`BLOCK`/`DEFER`/`REQUIRE_MANUAL_REVIEW` post nothing | `packages/reybeam/src/settlement/wave2-path.ts:20-25` | Integration via `services/accounts` in `full-stack.test.ts` | `AGENTS.md` |
| A6 | Integer minor units only in domain | `tools/architectural-linter/src/reybeam-guards.ts:181-218` | `tools/architectural-linter/src/reybeam-guards.test.ts` | `AGENTS.md` |
| A7 | No yield/APY/growth-rate fields | `tools/architectural-linter/src/reybeam-guards.ts:148-173` | `tools/architectural-linter/src/reybeam-guards.test.ts` | `AGENTS.md` |
| A8 | Per-device transfer cap enforced at release gate | `packages/reybeam/src/wave5/master-release-gate.ts:185-191` | `packages/reybeam/tests/master-release-gate.test.ts:188-201` | `packages/reybeam/src/wave5/monetary-safety.ts` |
| A9 | Ledger conservation at release gate | `packages/reybeam/src/wave5/master-release-gate.ts:194-200` | `packages/reybeam/tests/master-release-gate.test.ts:154-167` | `full-stack.test.ts:374-377` |
| A10 | Double-spend / dedup blocks replay | `packages/reybeam/src/wave5/master-release-gate.ts:203-211` | `packages/reybeam/tests/master-release-gate.test.ts:204-214`, `packages/reybeam/src/durable/dedup.test.ts` | Runbook [reconciliation](../runbooks/reybeam/reconciliation-double-spend-recovery.md) |

## B. Package boundary (no parallel authority)

| ID | Control | Implementation | Test evidence | Document evidence |
| --- | --- | --- | --- | --- |
| B1 | Single owner `packages/reybeam` | `docs/architecture/manifest.json` (component `reybeam`) | `tools/architectural-linter/src/reybeam-constitution.test.ts:11-31` | Constitution registry |
| B2 | No `services/*` imports in domain | `tools/architectural-linter/src/reybeam-guards.ts:90-100` | `tools/architectural-linter/src/reybeam-guards.test.ts`, `packages/reybeam/src/architecture-guards.test.ts:27-51` | ADR-0049 |
| B3 | No `postJournal` in domain | `packages/reybeam/src/architecture-guards.test.ts:35` | Same | Gateway doc |
| B4 | No Execution Authority issuance in domain | `packages/reybeam/src/architecture-guards.test.ts:36-37` | Same | `AGENTS.md` |
| B5 | No competing ledger/mint packages | `tools/architectural-linter/src/reybeam-guards.ts:258-268` | `reybeam-constitution.test.ts:31` | Productization freeze |
| B6 | No live `fetch` in domain source | `packages/reybeam/src/architecture-guards.test.ts:38` | Same | Deployment posture CI |

## C. Simulation and live posture

| ID | Control | Implementation | Test evidence | Document evidence |
| --- | --- | --- | --- | --- |
| C1 | `ENVIRONMENT` is `simulation` for release | `packages/reybeam/src/wave5/simulation-posture.ts:49-59` | `master-release-gate.test.ts:89` | `packages/config/src/flags.ts` |
| C2 | Compile-time `LIVE_*` flags off | `packages/reybeam/src/wave5/simulation-posture.ts:29-42,54` | `master-release-gate.test.ts:92-103` | `AGENTS.md` |
| C3 | ReyBeam capabilities not live-active | `packages/reybeam/src/wave5/simulation-posture.ts:55-56,69-70` | `master-release-gate.test.ts:105-116` | `live-capabilities.ts:223-242` |
| C4 | Registry status `LICENSE_REQUIRED` | `packages/reybeam/src/wave5/simulation-posture.ts:57-58,72-76` | `master-release-gate.test.ts:105-116` | [regulatory-control-matrix.json](../reybeam/regulatory-control-matrix.json) |
| C5 | Wave 3: no live radio/network dependency | `packages/reybeam/src/transport/release-gate.ts:56-62` | `packages/reybeam/tests/transport-release-gate.test.ts` | Gateway doc § Live capability |
| C6 | Wave 4: no live push/network | `packages/reybeam/src/messaging/release-gate.ts:61-67` | `packages/reybeam/tests/messaging-release-gate.test.ts` | Same |
| C7 | No `CONFIRMED_BY_COUNSEL` in matrix | `docs/reybeam/regulatory-control-matrix.json` | `reybeam-wave5-documentation.test.ts:91-108` | This checklist |

## D. Transport and messaging confidentiality

| ID | Control | Implementation | Test evidence | Document evidence |
| --- | --- | --- | --- | --- |
| D1 | Envelope digest stable across hops | `packages/reybeam/src/transport/release-gate.ts:77-88` | `transport-release-gate.test.ts`, `transport-conformance.test.ts` | ADR-0049 |
| D2 | No plaintext at relay | `packages/reybeam/src/messaging/release-gate.ts:79-88` | `master-release-gate.test.ts:170-186` | `messaging/content-exposure.ts` |
| D3 | No plaintext at global plane | Same | `master-release-gate.test.ts:136-152` | Same |
| D4 | Outbound messaging COSE E2E encrypted | `packages/reybeam/src/messaging/release-gate.ts:70-77` | `messaging-release-gate.test.ts` | ADR-0050 |
| D5 | Unapproved senders not delivered | `packages/reybeam/src/messaging/release-gate.ts` (UNAPPROVED_SENDER) | `messaging/conformance.test.ts`, `contacts.test.ts` | Wave 4 handbook |
| D6 | Transport receipts ≠ financial settlement | `packages/reybeam/src/receipt/scope.ts` | `scoped-receipt.invariants.test.ts` | ADR-0049 receipt table |
| D7 | Golden wire vectors | `packages/reybeam/src/wire/` | `packages/reybeam/tests/conformance.test.ts`, `tests/vectors/` | chunk-reybeam-wave0-wire |

## E. Durable state and recovery

| ID | Control | Implementation | Test evidence | Document evidence |
| --- | --- | --- | --- | --- |
| E1 | Wave 1 invariant bundle at master gate | `packages/reybeam/src/durable/invariants.ts:19-76` | `master-release-gate.test.ts:133-140` | Persistence doc |
| E2 | Apply count at most one | `invariants.ts:22-28` | `properties.test.ts:147-180` | — |
| E3 | Stored receipt implies inbox | `invariants.ts:49-65` | `durable.test.ts`, `properties.test.ts` | — |
| E4 | Conflict never auto-applied | `invariants.ts:30-35` | `properties.test.ts:206+` | — |
| E5 | Expiry not extended by transport | `invariants.ts:37-45` | `properties.test.ts` | — |
| E6 | Quarantine fail-closed | `packages/reybeam/src/durable/quarantine.ts` | `quarantine.test.ts` | Runbook [incident](../runbooks/reybeam/incident-response.md) |
| E7 | PostgreSQL durable adapters | `packages/persistence/src/reybeam/` | `tests/persistence/reybeam-durable.test.ts`, `reybeam-mailbox.test.ts` | [PERSISTENCE.md](../reybeam/PERSISTENCE.md) |
| E8 | Crash recovery replay | `packages/reybeam/src/durable/recovery.ts` | `recovery.test.ts`, `accept-atomic.test.ts` | DR runbook |

## F. Gateway, ops, and kill switches

| ID | Control | Implementation | Test evidence | Document evidence |
| --- | --- | --- | --- | --- |
| F1 | Gateway admission: auth, capability token, rate limit | `packages/reybeam/src/gateway/admission.ts:55+` | `gateway/admission.test.ts` | Gateway doc |
| F2 | Untrusted JSON cannot bypass admission | `gateway/admission.ts:43-45,58` | `admission.test.ts` (skipCapabilityCheck fixtures) | — |
| F3 | Infrastructure kill switches: agent cannot disengage | `packages/reybeam/src/wave5/kill-switch.ts:61-63,82-88` | `kill-switch.test.ts`, `master-release-gate.test.ts:217-238` | [kill-switch runbook](../runbooks/reybeam/kill-switch-procedures.md) |
| F4 | Ops DR drill harness | `packages/reybeam/src/ops/dr-drill.ts` | `ops-dr-drill.test.ts`, `runbook-commands.test.ts` | [DR drill](../runbooks/reybeam/disaster-recovery-drill.md) |
| F5 | Auditor evidence export (read-only) | `packages/reybeam/src/ops/evidence-export/` | `tests/reybeam-auditor-evidence-export.test.ts` | Handoff doc |
| F6 | Observability privacy surface | `packages/reybeam/src/observability/privacy.ts` | `observability.test.ts`, `observability-offline-transfer-e2e.test.ts` | — |

## G. Regulatory rows (money movement)

Each matrix row in [`regulatory-control-matrix.json`](../reybeam/regulatory-control-matrix.json)
maps to controls A1–A10 and C7. Auditor should trace `kernelGate` and `evidence[]`
fields per row; legal review states remain `RESEARCH_REQUIRED` or
`LICENSE_REQUIRED` only.

## Master release gate status

On a green CI run, the following violation codes must **not** appear when
evaluating the baseline (`master-release-gate.test.ts:84-88`) or full-stack
bundle (`full-stack.test.ts:430-433`):

`WAVE1_INVARIANT_BREACH`, `WAVE3_SUBGATE_FAILED`, `WAVE4_SUBGATE_FAILED`,
`LIVE_REYBEAM_CAPABILITY_REACHABLE`, `COMPILE_TIME_LIVE_FLAG_ENABLED`,
`REYBEAM_CAPABILITY_NOT_LICENSE_REQUIRED`, `NON_SIMULATION_ENVIRONMENT`,
`NON_CANONICAL_SETTLEMENT_PATH`, `PLAINTEXT_AT_RELAY`, `PLAINTEXT_AT_GLOBAL_PLANE`,
`LIVE_DEPENDENCY_REACHABLE`, `PER_DEVICE_CAP_BREACHED`, `DOUBLE_SPEND_NOT_BLOCKED`,
`LEDGER_CONSERVATION_VIOLATION`, `AI_FLIPPABLE_KILL_SWITCH`.

Explicit open gaps and partial coverage are listed in
[H6_COVERAGE_REPORT.md](../reybeam/H6_COVERAGE_REPORT.md) — not hidden here.