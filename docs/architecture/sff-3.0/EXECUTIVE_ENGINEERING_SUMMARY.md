# SFF 3.0 — executive engineering summary (SFF3-001)

**Audited commit:** `576dccd88b0a50dba39a226237e5262527b9f5f8`  
**Date:** 2026-11-28  
**Environment:** `simulation` — no `LIVE_*` flags enabled

## Purpose

This audit establishes the engineering baseline for Sovereign Financial Fabric **3.0** across three modernization families:

- **ATLAS** — trusted ledger and atomic settlement
- **PRISM** — programmable rails and payment settlement mechanisms
- **NEXUS** — economic exchange and unified signaling

The repository already implements a **single authoritative financial spine**. SFF 3.0 must **extend and harden** that spine, not replace it.

## What is already canonical and working

1. **Authorization spine** — `ActionIntent` → Compliance Kernel (six proofs) → signed Execution Authority → `Ledger.postJournal` / `openAccount` → Evidence Vault → domain events. Kernel gating is CI-enforced (`scripts/check-kernel-gating.mjs`).
2. **Money model** — integer minor units (`packages/money`); no floating-point balances on accounts.
3. **Single ledger owner** — `packages/ledger`; balances are projections from journals (`services/accounts`).
4. **Single chain owner** — `packages/sunrey-chain` (Rust BFT node + simulation TS runtime). Application ledger remains authoritative for customer fiat positions.
5. **Single Kernel and EA** — `packages/kernel` issues authority; `packages/permissions` defines and verifies it.
6. **Persistence adapter** — PostgreSQL behind ports (`packages/persistence`); four bounded databases migrated.
7. **Event fabric** — versioned events, outbox/inbox/replay abstractions (`packages/events`).
8. **171 declared capabilities** on `main`, each with a manifest owner; architecture linter passes.

**Test surface:** 909 test files discovered under `tests/` and package `src/` trees (see inventory).

## Critical gaps for SFF 3.0 (do not rebuild — integrate)

| Gap | Impact on SFF 3.0 | Recommended class |
| --- | --- | --- |
| Exchange/custody settlement uses in-memory coin/fiat ports, not `Ledger.postJournal` | ATLAS atomic settlement incomplete | **Integration** |
| Public SDK/BFF paths vs Kernel-gated `services/accounts` | NEXUS API authority split | **Hardening** |
| Holds and some settlement state ephemeral (no PG) | ATLAS durability | **Extension** |
| All regulated providers are fixtures/sandbox | PRISM live rails absent by design | **Reuse** simulation harness |
| `blockchain-runtime` PARTIAL (no WASM/EVM) | Not a defect; intentional | **No action** unless product changes |
| Agent/Helios paths proposal-only or simulation execution | NEXUS must not grant EA to agents | **Hardening** (already structural) |
| Production/mainnet ceremonies exist as **rehearsal only** | SFF 3.0 stays simulation | **Reuse** gates; no activation |

## ATLAS / PRISM / NEXUS positioning

**ATLAS** should own ledger-backed atomicity: DVP between exchange, custody, and `Ledger.postJournal`, durable holds, evidence persistence, and chain finality **receipts** for reconciliation — without a second ledger or chain.

**PRISM** should deepen `packages/payments` and provider runtime: corridor policy as Kernel **filters**, sandbox conformance, outbox durability, and credential envelopes (`packages/security/src/regulated/credentials`) — without live rail enablement in this program phase.

**NEXUS** should unify signaling on `packages/events`, tighten BFF mutation routing, qualify webhook/replay operations, and keep intelligence layers (PEG, EAF, HIN, AI, agents) **non-authoritative**.

## 60 work packages

[`work-package-recommendations.json`](./work-package-recommendations.json) maps **SFF3-WP-001 … SFF3-WP-060** (20 per family). Classifications:

- **Reuse** — canonical owner already exists; wire or document
- **Integration** — connect existing owners (e.g. exchange → ledger)
- **Hardening** — CI, audits, fail-closed, qualification
- **Extension** — new behavior on canonical owner (no parallel package)

**Forbidden:** second ledger, second blockchain, Kernel replacement, EA replacement, production activation.

## Baseline CI

See [`baseline-ci-results.json`](./baseline-ci-results.json) for commands run at audit time. Architectural invariants and JSON integrity **passed** on the audited commit. Full `npm test` outcome is recorded there (including any pre-existing failures documented explicitly).

## Next step for engineering

Execute work packages in dependency order: **ATLAS integration (ledger settlement)** before **PRISM rail expansion** before **NEXUS API signaling hardening**. Update [`sunrey-canonical-implementation-inventory.json`](../../productization/sunrey-canonical-implementation-inventory.json) only when implementation changes — this SFF 3.0 directory is the modernization program baseline.