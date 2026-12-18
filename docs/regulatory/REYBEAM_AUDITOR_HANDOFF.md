# ReyBeam auditor handoff (simulation / pre-audit)

**Not legal advice. Not production authorization. No independent audit has been
executed or passed.**

This document orients an external reviewer to ReyBeam scope on `main`, what is
real versus simulated, hard invariants, and topics that still require counsel
or licensed activation.

## 1. System scope

| Item | Value |
| --- | --- |
| **Product** | ReyBeam — offline-first P2P messaging and **deferred** money transfer |
| **Repository** | `reyesnick54/solstice` |
| **Domain owner** | `packages/reybeam` (`@solstice/reybeam`) |
| **Durable storage** | `packages/persistence/src/reybeam` |
| **Financial mutation** | `services/accounts` → Compliance Kernel → Execution Authority → `Ledger.postJournal` |
| **Environment on `main`** | `simulation` (`packages/config/src/flags.ts`) |
| **Live ReyBeam capabilities** | Declared only; **no adapter files** (`packages/config/src/live-capabilities.ts:223-242`) |

ReyBeam is a **TypeScript domain library** plus simulation harnesses. It is not
a standalone production payment network on `main`.

## 2. Architecture summary

```mermaid
flowchart TB
  subgraph device [Device / simulator]
    TB[Transport sim BLE mesh relay]
  end
  subgraph domain [packages/reybeam]
    VAL[Validate wire objects receipts]
    PROP[Settlement proposals only]
  end
  subgraph persist [packages/persistence/reybeam]
    PG[(PostgreSQL adapters)]
  end
  subgraph canonical [Canonical SunRey owners]
    K[Compliance Kernel]
    EA[Execution Authority]
    L[Ledger]
    EV[Evidence Vault]
  end
  TB --> VAL
  VAL --> PG
  PROP -->|ActionIntent materialization outside package| K
  K -->|ALLOW| EA
  EA --> L
  K --> EV
  L --> EV
```

Binding references:

- [ADR-0049 ReyBeam architecture](../architecture/adr/ADR-0049-reybeam-architecture.md)
- [ADR-0050 Signature / PQ profile](../architecture/adr/ADR-0050-reybeam-signature-pq-profile.md)
- [ADR-0051 Device custody (open)](../architecture/adr/ADR-0051-reybeam-device-custody-pq-hsm-provider.md)
- [Engineering handbook](../reybeam/ENGINEERING_HANDBOOK.md)
- [Constitution](../architecture/constitution.md)

## 3. Simulated vs real

| Concern | On `main` | What would change for licensed live |
| --- | --- | --- |
| BLE / NFC / QR radio | Simulators (`packages/reybeam/src/testing/`) | Registered adapter files + `assertLiveCapabilityActive` |
| Push notifications | `createMessagingSimulator` | `reybeam-offline-messaging` activation + licence reference |
| Peer money transfer | Kernel path tested via `full-stack.test.ts` | `reybeam-offline-transfer` activation + licence reference |
| Banks / FX / custody | Not invoked by ReyBeam domain | Unchanged SunRey customer-funds gates |
| Device secure element / HSM | Software simulation; ADR-0051 **deferred** | Counsel + provider selection |
| Post-quantum signing | Profile declared; not production-active | ADR-0050 cutover plan |
| PostgreSQL | Real engine in CI persistence job | Production ops profile (TLS, roles) per platform docs |
| Evidence Vault | Canonical hash chain in tests | Same owner; production deployment |

Compile-time `LIVE_*` flags and `ENVIRONMENT` defaults must remain simulation /
false in committed code (`AGENTS.md`). Runtime live activation requires
`SUNREY_LIVE_CAPABILITIES` and `SUNREY_LIVE_AUTHORIZED_BY` (not set in repo).

## 4. Hard invariants (non-negotiable)

1. **No ledger mutation inside `packages/reybeam`** — boundary tests at
   `packages/reybeam/src/architecture-guards.test.ts:27-38`.
2. **Settlement path id** — only `reybeam/wave2/kernel-ledger`
   (`settlement/wave2-path.ts:6`).
3. **Kernel before journal** — `validateWave2SettlementAttempt`
   (`wave2-path.ts:67-104`).
4. **Transport ≠ money** — receipt scopes (`receipt/scope.ts`); transport
   receipts are not financial authorization (ADR-0049).
5. **Simulation release gates** — master gate aggregates Wave 1–4 subgates and
   posture (`wave5/master-release-gate.ts:124-234`).
6. **No counsel-confirmed regulatory rows** — matrix enforcement in
   `regulatory-control-matrix.json` + `reybeam-wave5-documentation.test.ts:91-108`.
7. **Agents cannot disengage infrastructure kill switches**
   (`wave5/kill-switch.ts:61-63`).
8. **Customer-funds capabilities stay `LICENSE_REQUIRED`** until a reviewed
   licence reference exists (`live-capabilities.ts:223-232`).

## 5. What still requires counsel or external work

| Topic | Engineering state | External need |
| --- | --- | --- |
| Offline possession of transfer intents | `RESEARCH_REQUIRED` matrix row | Legal classification |
| Borrowed-link intermediary duties | Open question in handbook | Regulatory role analysis |
| Corridor / licence enablement | Chunk 161 operating scope; disabled corridors | Counsel + licences |
| Device key custody | ADR-0051 deferred | Provider + counsel |
| PQ migration | ADR-0050 candidate profile | Platform crypto governance |
| Independent security audit | Package prepared; **not executed** | Commission auditor |
| External pentest | Platform scope docs exist; ReyBeam-specific live surface minimal on `main` | Scoped when live adapters exist |
| Production incident / live DR | Runbooks written; rehearsal simulation-only | Ops program |

**Do not** interpret passing CI or this handoff as `CONFIRMED_BY_COUNSEL` or
production approval.

## 6. Evidence bundle for reviewers

| Artifact | Path |
| --- | --- |
| Security checklist (control → test map) | [REYBEAM_PRE_AUDIT_SECURITY_CHECKLIST.md](./REYBEAM_PRE_AUDIT_SECURITY_CHECKLIST.md) |
| Coverage / gaps (H6) | [H6_COVERAGE_REPORT.md](../reybeam/H6_COVERAGE_REPORT.md) |
| Regulatory matrix | [regulatory-control-matrix.md](../reybeam/regulatory-control-matrix.md) |
| Runbooks | [docs/runbooks/reybeam/](../runbooks/reybeam/README.md) |
| Platform audit package (shared controls) | [SUNREY_EXTERNAL_SECURITY_AUDIT_PACKAGE.md](../productization/SUNREY_EXTERNAL_SECURITY_AUDIT_PACKAGE.md) |

### Commands to reproduce engineering evidence

```bash
npm run integrity:check
npm run lint:architecture
npm test
npm run typecheck
npm run db:up && npm run db:migrate && npm run test:persistence
```

Targeted ReyBeam suites:

```bash
npm test --workspace=@solstice/reybeam
npm test -- tests/reybeam-auditor-evidence-export.test.ts tests/reybeam-relay-chain-settlement.test.ts
```

## 7. Consumer HTTP surface (simulation)

`services/api` exposes read models and **disabled-by-default** simulation
commands (`services/api/src/consumer/reybeam.test.ts:35`, `48-60`). Financial
mutation for customers remains on the Kernel-gated accounts spine, not ad-hoc
BFF journal writes.

---

*Pre-audit wave (H6): documentation plus concurrency/idempotency hardening in
`packages/reybeam` (command begin/complete/abort, dedup claim/release, offline
reserve purse serialization), simulation crypto/transport hardening (COSE
profile, sealed-payload encoding, fragmentation limits, crypto negative tests in
`packages/reybeam/tests/crypto-negative.test.ts`), automated negative-path
Kernel gating for money mutators, and simulation-only fault-injection coverage.
Financial mutation still flows through `services/accounts` → Kernel →
Execution Authority → Ledger; no new journal authority inside the ReyBeam domain
package; production flags remain simulation-only.*
