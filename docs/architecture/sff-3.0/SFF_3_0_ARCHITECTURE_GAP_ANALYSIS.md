# SFF 3.0 architecture gap analysis

Human-readable companion to the gap matrices and capability inventory. Every statement below is backed by repository paths cited in [`sff-3.0-capability-inventory.json`](./sff-3.0-capability-inventory.json).

---

## 1. SunRey blockchain and consensus

| Item | Evidence | Status | SFF 3.0 guidance |
| --- | --- | --- | --- |
| Canonical owner | `packages/sunrey-chain`, Rust `rust/crates/consensus` | **Simulated** product; Rust BFT implemented | **Reuse** chain owner; bind finality receipts to ATLAS reconciliation |
| Application ledger | `packages/ledger` | **Implemented** | Remains financial source of truth |
| TS wallet `height++` | Documented in Phase A inventory | **Test double** | Do not treat as consensus authority |
| `blockchain-runtime` | `manifest.json` capability | **Partial** (no WASM/EVM by design) | Not an SFF 3.0 blocker |

**ATLAS gap:** Atomic settlement between chain-native assets and banking ledger is not fully wired.  
**PRISM gap:** N/A beyond settlement finality timestamps.  
**NEXUS gap:** P2P/testnet signaling exists; explorer UI is non-authoritative.

---

## 2. SunRey Coin and MoonRey Coin

| Item | Evidence | Status | SFF 3.0 guidance |
| --- | --- | --- | --- |
| Supply book | `packages/sunrey-chain/src/economics/supply.ts` | **Simulated** | **Reuse**; do not alter genesis/supply in SFF 3.0 |
| Monetary constitution | Chunk 71 `economics/constitution.ts` | **Implemented** simulation | **Harden** regression tests (ATLAS WP) |
| MoonRey issuance | `moonrey-issuance-engine` owner | **Inactive** production valuation | **Extension** of policy gov only |

---

## 3. Universal ledger and double-entry accounting

| Item | Evidence | Status | SFF 3.0 guidance |
| --- | --- | --- | --- |
| Journal API | `packages/ledger/src/journal.ts` | **Implemented** | **ATLAS** core — extend, never replace |
| Balances | `services/accounts/src/balances.ts` | **Implemented** projection | Enforce “no balance field on Account” |
| Holds | `services/accounts/src/hold-store.ts` | **Ephemeral** | **Extension** — PostgreSQL durability (ATLAS) |

---

## 4. Banking, payments, FX (PRISM)

| Item | Evidence | Status | SFF 3.0 guidance |
| --- | --- | --- | --- |
| Banking orchestration | `services/accounts` | **Implemented** | Kernel-gated mutations only |
| Payments | `packages/payments` | **Simulated** rails | **Reuse** `RailAdapter`; expand conformance |
| FX | `packages/payments/src/fx-quote.ts` | **Simulation** pricing | **Harden** stale-quote guards |
| Provider candidates | `packages/payments/src/production-candidate` | **Fixture** | **Reuse** Chunk 151 packets |

**Gap:** No live bank/FX connectivity (correct for simulation). PRISM work packages focus on **programmability and rehearsal**, not production rails.

---

## 5. Exchange, custody, wallet

| Item | Evidence | Status | SFF 3.0 guidance |
| --- | --- | --- | --- |
| Exchange | `packages/sunrey-exchange` | **Simulated** matching | **NEXUS** signaling |
| Native settlement | `native-settlement` paths | **Partial** vs ledger | **ATLAS integration** priority |
| Custody | `packages/custody` | **Simulation** + Travel Rule fixtures | **Integrate** journals with ledger |
| Wallets | `packages/sunrey-chain` sovereign wallet modules | **Simulated** | **Reuse**; no second wallet authority |

---

## 6. Compliance Kernel and Execution Authority

| Item | Evidence | Status | SFF 3.0 guidance |
| --- | --- | --- | --- |
| Kernel | `packages/kernel/src/kernel.ts` | **Implemented** | **Reuse** — no SFF 3.0 replacement |
| EA | `packages/permissions/src/execution-authority.ts` | **Implemented** | Single issuer (Kernel) |
| Gating CI | `scripts/check-kernel-gating.mjs` | **Enforced** | **Harden** on new mutators |

---

## 7. Identity, permissions, capabilities

| Item | Evidence | Status | SFF 3.0 guidance |
| --- | --- | --- | --- |
| Identity | `packages/identity` | **Simulation** KYC | **Reuse**; live vendor out of scope |
| ActionIntent | `packages/permissions` | **Implemented** | Only Kernel entry envelope |
| Agent mandates | `packages/sunrey-agent` | **Proposal-only** | **NEXUS**; never grant EA |

---

## 8. Helios and financial agents

| Item | Evidence | Status | SFF 3.0 guidance |
| --- | --- | --- | --- |
| Personal Economy Agent | `packages/agent` | **Isolated** — no platform dep | **Reuse** structural isolation |
| Helios execution connectivity | `packages/platform/src/helios/execution-connectivity` | **Simulation** qualified | **NEXUS** + **PRISM** boundaries documented in `docs/helios/execution/` |
| Grow orchestrator | `packages/platform` | **Plans only** | No execution path |

---

## 9. HIN, PDV, economic awareness

| Item | Evidence | Status | SFF 3.0 guidance |
| --- | --- | --- | --- |
| HIN | `packages/information-market` | **Implemented** | **NEXUS** rights/events |
| PDV | `packages/personal-data-vault` | **Implemented** | Off-chain sensitive data |
| EAF adapter | `packages/economic-awareness-fabric` | **Implemented** non-authoritative | **NEXUS**; semantics in chain `economic-awareness-fabric` |

---

## 10. Evidence, productive economy, persistence

| Item | Evidence | Status | SFF 3.0 guidance |
| --- | --- | --- | --- |
| Evidence Vault | `packages/evidence` | **Implemented** | **ATLAS** sealing |
| Productive oracles | `sunrey-production-oracles` | **Inactive** production | **Reuse** certification sandbox |
| PostgreSQL | `packages/persistence`, `db/` | **Implemented** | **Extend** outbox/holds |

---

## 11. APIs, crypto, CI/CD, deployment

| Item | Evidence | Status | SFF 3.0 guidance |
| --- | --- | --- | --- |
| Consumer BFF | `services/api` | **Implemented** | Route mutations via accounts + Kernel |
| OpenAPI | `api/` | **Contract** | **NEXUS** alignment |
| Crypto / PQC | `packages/security`, Chunk 60 docs | **Testnet PQC** | **Harden** policy; not quantum-proof |
| CI | `.github/workflows/ci.yml` | **Seven-stage** pipeline | See baseline results |
| Hetzner sandbox | `docs/deployment/SUNREY_HETZNER_SANDBOX_DEPLOYMENT.md` | **Simulation** deploy guide | **NEXUS** acceptance automation |

---

## Family-level gap summary

### ATLAS

**Strengths:** Ledger, EA, Evidence, accounts orchestration.  
**Gaps:** Exchange/custody ledger integration, durable holds, atomic DVP qualification.  
**Do not:** Create `packages/ledger-v2`, settlement chain, or parallel mint.

### PRISM

**Strengths:** Payments domain model, sandbox rails, Kernel corridor concepts, provider credential plane.  
**Gaps:** Live rails (intentionally off), payment outbox PG qualification, BFF banking HTTP consistency.  
**Do not:** Create second payment core or enable `LIVE_*`.

### NEXUS

**Strengths:** Events package, SDK, exchange consumer APIs, HIN/EAF intelligence layers.  
**Gaps:** API authority split with in-memory dev platform, webhook/replay ops qualification, cross-service signaling tests.  
**Do not:** Let read models or agents become system of record.

---

## Duplicate authority watchlist

Recorded in inventory `duplicateAuthorityFindings[]`:

1. Exchange in-memory ports vs `Ledger.postJournal`
2. SDK `DevelopmentPlatform` vs `services/accounts`
3. Rust consensus vs TS wallet simulation
4. Protocol treasury vs customer treasury (separate bounded contexts — **not** a merge candidate)

---

## Work package mapping

All **60** packages are listed in [`work-package-recommendations.json`](./work-package-recommendations.json) with `classification` ∈ {reuse, integration, hardening, extension}. Family-specific matrices: [`atlas-gap-matrix.json`](./atlas-gap-matrix.json), [`prism-gap-matrix.json`](./prism-gap-matrix.json), [`nexus-gap-matrix.json`](./nexus-gap-matrix.json).