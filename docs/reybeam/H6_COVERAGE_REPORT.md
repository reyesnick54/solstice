# ReyBeam H6 hardening coverage report

Pre-audit consolidation for engineering workstreams **H6.1–H6.9**. This report
lists automated coverage, explicit gaps, and any annotated or conditional test
behavior. Nothing below is hidden: open items are intentional simulation
limitations or documented follow-ups.

Related: [Pre-audit security checklist](../regulatory/REYBEAM_PRE_AUDIT_SECURITY_CHECKLIST.md) · [Auditor handoff](../regulatory/REYBEAM_AUDITOR_HANDOFF.md)

## H6 workstream map

| Stream | Scope | Primary evidence |
| --- | --- | --- |
| **H6.1** | Constitution, manifest owner, CI boundary guards | `reybeam-constitution.test.ts`, `reybeam-guards.test.ts`, `architecture-guards.test.ts` |
| **H6.2** | Wire codec, canonical encoding, golden vectors | `tests/conformance.test.ts`, `tests/vectors/*.json` |
| **H6.3** | Application objects, envelope digest, COSE profile | `object/validate.test.ts`, `envelope-identity.test.ts`, `codec/codec.test.ts` |
| **H6.4** | Durable Wave 1 store, dedup, quarantine, properties | `durable/*.test.ts`, `tests/properties.test.ts` |
| **H6.5** | Transport simulation, relay chain, Wave 3 release gate | `transport-release-gate.test.ts`, `transport-conformance.test.ts`, `relay-chain.test.ts` |
| **H6.6** | Messaging flow, federation, Wave 4 release gate | `messaging-flow.test.ts`, `messaging-release-gate.test.ts`, `messaging-conformance.test.ts` |
| **H6.7** | Settlement Wave 2 path, accounts integration, master gate | `full-stack.test.ts`, `master-release-gate.test.ts`, `tests/reybeam-relay-chain-settlement.test.ts` |
| **H6.8** | Gateway admission, kill switches, ops/DR, observability | `gateway/admission.test.ts`, `ops/kill-switch.test.ts`, `tests/ops-dr-drill.test.ts`, `observability-offline-transfer-e2e.test.ts` |
| **H6.9** | Persistence, auditor export, regulatory docs, runbooks | `tests/persistence/reybeam-*.test.ts`, `reybeam-auditor-evidence-export.test.ts`, `reybeam-wave5-documentation.test.ts`, `docs/runbooks/reybeam/` |

## Master release gate (Wave 5)

| Check | Status | Evidence |
| --- | --- | --- |
| Synthetic baseline passes | **Green** | `packages/reybeam/tests/master-release-gate.test.ts:84-88` |
| Full-stack telemetry bundle passes | **Green** | `packages/reybeam/tests/full-stack.test.ts:430-433` |
| Negative cases for each violation code | **Covered** | `master-release-gate.test.ts:92-238` |

Posture capture: `captureReyBeamSimulationPosture` at
`packages/reybeam/src/wave5/simulation-posture.ts:49-59`.

## Test inventory summary

| Area | Test files (count) | `it.skip` / `todo(` |
| --- | ---: | --- |
| `packages/reybeam` | 51 | **0** |
| Root `tests/reybeam-*` | 4 | **0** |
| Persistence ReyBeam | 2 | **0** |
| Architectural linter ReyBeam | 4 | **0** |
| `services/api` consumer ReyBeam | 1 | **0** |

No annotated-failing tests remain in ReyBeam suites on `main`.

## Conditional / partial test behavior (not failures)

| Location | Behavior | Auditor note |
| --- | --- | --- |
| `transport-conformance.ts:122-135` | If `openSession` fails, later checks record `false` with detail `skipped: session not opened` | Adapter conformance report is conditional on session open; simulators used in CI open successfully |
| `transport-conformance.ts:167-182` | Same pattern when reopen fails | Same |
| `gateway/admission.test.ts` | Uses `skipCapabilityCheck: true` in isolated fixtures | Proves optional test hook only; production admission path tests full token checks |
| `master-release-gate.test.ts` | Uses `simulate_agent_can_flip` planted violation | Negative test only; not a failing baseline |

## Explicit gaps and open items

### G1 — Wave 1 snapshot checker vs tombstone invariant

- **Declared:** `TOMBSTONE_NEVER_RESURRECTED` in `REYBEAM_WAVE1_INVARIANT_IDS` (`invariants.ts:3-8`).
- **Checker:** `checkReyBeamWave1Invariants` (`invariants.ts:19-75`) does not scan tombstone resurrection; absent failures, the id is reported `held: true` via the completion loop (`invariants.ts:68-74`).
- **Behavior coverage:** Store rejects resurrecting admits (`properties.test.ts:182-204`, code `OBJECT_TOMBSTONED` at `durable/store.ts:195`).
- **Gap:** Master gate Wave 1 bundle does not independently detect tombstone resurrection from snapshot-only data.
- **Remediation (future):** Extend `checkReyBeamWave1Invariants` or gate input construction — out of scope for this documentation-only wave.

### G2 — ADR implementation status drift

- **ADR-0049** header lists `Implementation status: NOT_IMPLEMENTED` (`ADR-0049-reybeam-architecture.md:5`).
- **Manifest / chunk-dependencies** list `reybeam` as `IMPLEMENTED` (`chunk-dependencies.md:103`).
- **Gap:** Auditor-facing docs disagree; engineering treats domain code on `main` as authoritative for simulation.

### G3 — Counsel and licensing (by design, not test failures)

- All regulatory matrix rows: `RESEARCH_REQUIRED` or `LICENSE_REQUIRED`; **zero** `CONFIRMED_BY_COUNSEL` (`regulatory-control-matrix.json`).
- Live capabilities `reybeam-offline-transfer` / `reybeam-offline-messaging`: empty `adapterFiles` (`live-capabilities.ts:230-231, 241-242`).

### G4 — Handbook open questions (H6.9 docs)

Unresolved product/legal topics listed in `ENGINEERING_HANDBOOK.md` § Open questions (items 1–6): offline intent classification, borrowed-link duties, device custody (ADR-0051), PQ cutover, corridor licensing, hardware MTU matrix.

### G5 — Production cryptography and HSM

- `PRODUCTION_HSM_KMS_CONFIGURED` remains platform `false` (Phase I security hardening).
- ADR-0051 explicitly defers secure-element / HSM vendor selection.
- PQ profile `reybeam-crypto/2-pq-candidate` is not production-active (ADR-0050).

### G6 — Live operations and pentest

- Runbooks under `docs/runbooks/reybeam/` describe procedures; `ENGINEERING_HANDBOOK.md:190-191` states live incident handling is **out of scope** on `main`.
- No ReyBeam-specific external pentest report; platform scope only (`SUNREY_EXTERNAL_PENTEST_SCOPE.md`).

### G7 — Consumer BFF command surface

- Simulation payment commands require explicit env flag (`reybeam.test.ts:48-60`); default `commandsEnabled: false` (`reybeam.test.ts:35`).
- **Gap vs production API hardening:** broader `services/api` authentication posture is a platform Wave 7 item; ReyBeam read/command routes are simulation-gated.

### G8 — No dedicated negative test for non-simulation `ENVIRONMENT` in master gate

- `NON_SIMULATION_ENVIRONMENT` is enforced (`master-release-gate.ts:150-153`) but baseline tests rely on real `captureReyBeamSimulationPosture()` (`simulation` on `main`).
- **Gap:** No unit test plants `environment: 'production'`; reliance on compile-time defaults + CI deployment posture scripts.

### G9 — Federation and cross-cell messaging

- Covered by `messaging/federation.test.ts` and flow tests; **no** live multi-region deployment test (simulation cells only).

## H6.1–H6.9 exit criteria

| Stream | Exit | Blockers |
| --- | --- | --- |
| H6.1 | Green | None |
| H6.2 | Green | None |
| H6.3 | Green | G5 (production PQ/HSM) |
| H6.4 | Partial | G1 (invariant checker completeness) |
| H6.5 | Green | G6 (live radio) |
| H6.6 | Green | G6 (live push) |
| H6.7 | Green | G3 (licence) |
| H6.8 | Green | G6 (live ops) |
| H6.9 | Green | G2, G4 (docs/counsel) |

## Link integrity

Internal links for this package are checked in CI via
`tools/architectural-linter/src/reybeam-pre-audit-documentation.test.ts` together
with the Wave 5 documentation test.