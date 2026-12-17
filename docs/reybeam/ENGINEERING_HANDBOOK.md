# ReyBeam engineering handbook

Canonical domain owner: `packages/reybeam`. Architecture:
[ADR-0049](../architecture/adr/ADR-0049-reybeam-architecture.md). Simulation
only on `main`.

## Purpose

ReyBeam lets people exchange messages and **propose** money movement when
devices lack continuous internet. Proximity transports (simulated BLE/NFC/QR
chunking), store-and-forward, and borrowed-link uplinks move **signed frames**
and encrypted message content. They do **not** move ledger balances.

Settlement is deferred until SunRey integration materializes an `ActionIntent`,
the Compliance Kernel issues a decision, and — on `ALLOW` only — a verified
Execution Authority authorizes `Ledger.postJournal`.

## Domain model

### Immutable application objects

`ImmutableApplicationObject` (`packages/reybeam/src/application/application-object.ts`)
binds economic terms, recipient authority, and envelope identity. Objects are
created once; mutators are explicit and audit-friendly.

### Authenticated envelopes

`ReyBeamAuthenticatedEnvelope` (`packages/reybeam/src/object/types.ts`) carries
`schemaVersion`, `objectId`, `payload`, and `authentication`. Digest identity
is external (`envelopeDigest` + `objectKey`) via
`packages/reybeam/src/object/envelope-identity.ts`.

### Scoped receipts

Receipt scopes (`packages/reybeam/src/receipt/scope.ts`) separate transport,
recipient, and financial evidence:

| Scope | Issuer kinds | Financial |
| --- | --- | --- |
| `LOCAL_QUEUED`, `RELAY_STORED`, `CLOUD_STORED` | TRANSPORT | no |
| `RECIPIENT_STORED`, `READ_OR_HUMAN_ACK` | RECIPIENT | no |
| `PAYMENT_ACCEPTED`, `SETTLED` | FINANCIAL | yes |

`packages/reybeam/src/receipt/scoped-receipt.ts` enforces issuer authorization,
out-of-order ingestion rules, and **no downgrade** of established financial
outcomes.

### Offline transfer and settlement proposals

`ReyBeamOfflineTransferSettlementPayload` uses **string integer minor units**
(`transfer_minor_units`) aligned with `packages/money` — never floating point
(`packages/reybeam/src/settlement/offline-transfer.ts`).

The only permitted settlement path id is
`reybeam/wave2/kernel-ledger` (`packages/reybeam/src/settlement/wave2-path.ts`).

### Messaging

Threads, mailbox, federation residency, sender consent, and
`money_request` message kinds live under `packages/reybeam/src/messaging/`.
Money requests are messages; they are not journal posts.

### Transport (simulation)

Wave 3 adds ports, fragmentation, relay policy, borrowed-link metadata, and
release gates under `packages/reybeam/src/transport/`. Adapters must declare
simulation metadata (`live_dependency_reachable: false`).

### Durable core

Wave 1 durable accept/quarantine/recovery ports
(`packages/reybeam/src/durable/`) are domain interfaces; PostgreSQL adapters
live in persistence (see [Persistence](./PERSISTENCE.md)).

## API surface (domain library)

ReyBeam is primarily a **TypeScript domain library**, not a standalone public
HTTP product API on `main`. Exported surface: `packages/reybeam/src/index.ts`.

Notable contracts:

| Area | Entry | Role |
| --- | --- | --- |
| Objects / wire | `./object`, `./wire` | Parse, validate, encode |
| Receipts | `receipt/scope.ts`, `scoped-receipt.ts` | Evidence scopes |
| Settlement proposal | `settlement/offline-transfer.ts` | Intent-shaped payloads |
| Settlement path | `settlement/wave2-path.ts` | Integration guardrails |
| Transport | `transport/port.ts`, `settlement-port.ts` | Simulation ports |
| Messaging | `messaging/port.ts` | E2E messaging flow |
| Durable | `durable/ports.ts` | Accept / inbox / receipt issue |
| Release gates | `transport/release-gate.ts`, `messaging/release-gate.ts` | Simulation CI gates |

HTTP or mobile gateway routes, when added, must remain thin orchestration — see
[Gateway and operations](./GATEWAY_AND_OPERATIONS.md).

## Events and evidence

Durable event kinds (`packages/reybeam/src/durable/taxonomy.ts`):

- `reybeam:object.accepted`
- `reybeam:object.quarantined`
- `reybeam:object.expired`
- `reybeam:receipt.issued`
- `reybeam:messaging.delivery.advanced`
- `reybeam:messaging.abuse_reported`

Sealing uses the canonical Evidence Vault via
`packages/persistence/src/reybeam/evidence-vault-port.ts` (`createReyBeamEvidenceVaultPort`).
Kernel decisions and ledger outcomes are sealed by their canonical owners.

Domain events for wider fabric replay, when wired, must not bypass the vault
hash chain.

## Dependencies

### Allowed (domain)

- `@solstice/domain` — time, identifiers
- `@solstice/money` — Money type (integer minor units)
- `@solstice/security` — CryptoSuite alignment, COSE helpers
- `@solstice/config` — product posture helpers

### Forbidden in `packages/reybeam`

Enforced by `tools/architectural-linter/src/reybeam-guards.ts`:

- `services/*`
- Compliance Kernel submission or Execution Authority issuance
- Direct ledger journal writes
- Floating-point money fields or yield / APY / growth-rate fields

### Integration dependencies (outside the package)

| Need | Owner |
| --- | --- |
| `ActionIntent` + Kernel | `packages/kernel`, `packages/permissions` |
| Posting | `packages/ledger` via `services/accounts` |
| Evidence | `packages/evidence` |
| Durable storage | `packages/persistence/src/reybeam` |
| Live capability flags | `packages/config/src/live-capabilities.ts` |

## Security assumptions

- Device keys sign **intent**, not Execution Authority
  (ADR-0050, ADR-0051).
- Ed25519 is the simulation classical profile; PQ profile
  `reybeam-crypto/2-pq-candidate` is declared but not production-active.
- Message content uses COSE_Encrypt0 end-to-end encryption in messaging release
  gates (`messaging/release-gate.ts`).
- Relays and borrowed-link helpers may see ciphertext or digests; plaintext
  must not appear at relay or global-plane exposure sites
  (`messaging/content-exposure.ts`).
- `PRODUCTION_HSM_KMS_CONFIGURED` remains `false` platform-wide; ReyBeam does
  not embed raw keys in domain types.

## Compliance assumptions

- All ReyBeam money-movement controls are `RESEARCH_REQUIRED` or
  `LICENSE_REQUIRED` — see
  [regulatory-control-matrix.md](./regulatory-control-matrix.md).
- `reybeam-offline-transfer` and `reybeam-offline-messaging` are registered
  live capabilities with **no adapter files** on `main`.
- Country-specific payment logic stays in Kernel policy packs, not in ReyBeam
  domain services (repository constitution).
- Offline `SETTLEMENT_INTENT` / transfer payloads are evidence for Kernel
  evaluation, not proof of settlement.

## Failure modes

| Failure | Domain behavior | Financial impact |
| --- | --- | --- |
| Fragment loss / reorder | Reassembly stalls; transport receipts only | none |
| Borrowed-link drop | Bundle never ingested; intent may expire | none until online ingest |
| Relay not participating | `NON_PARTICIPANT_RELAY` release-gate violation | none |
| Duplicate ingress | Dedup index / idempotency keys | none |
| Corrupt durable row | `ReyBeamDurableCorruptionError`; fail closed | none |
| Kernel HOLD/BLOCK/DEFER | No Execution Authority | no journal |
| Expired intent | Validator rejects settlement materialization | no journal |
| Transport receipt mistaken for settlement | Blocked by `validateWave2SettlementAttempt` | prevented |

## Recovery

- Durable recovery ports (`packages/reybeam/src/durable/recovery.ts`) replay
  inbox/outbox state after crash; PostgreSQL tests in
  `tests/persistence/reybeam-durable.test.ts`.
- Quarantine path (`durable/quarantine.ts`) isolates toxic objects without
  silent drop.
- Store-and-forward queue (`transport/store-and-forward.ts`) retries egress on
  simulation schedules.
- Incident handling for live deployment is **out of scope** on `main`; Wave 5
  documents simulation recovery only.

## Tests

| Suite | Path |
| --- | --- |
| Package unit / property | `packages/reybeam/src/**/*.test.ts`, `packages/reybeam/tests/` |
| Wire golden vectors | `packages/reybeam/tests/vectors/` |
| Transport / messaging conformance | `transport-conformance.test.ts`, `messaging-conformance.test.ts` |
| Release gates | `transport-release-gate.test.ts`, `messaging-release-gate.test.ts` |
| Relay chain integration | `tests/reybeam-relay-chain-settlement.test.ts` |
| Persistence | `tests/persistence/reybeam-durable.test.ts`, `reybeam-mailbox.test.ts` |
| Architecture guards | `tools/architectural-linter/src/reybeam-guards.test.ts` |
| Wave 5 documentation | `tools/architectural-linter/src/reybeam-wave5-documentation.test.ts` |

Run package tests:

```bash
npm test --workspace=@solstice/reybeam
```

## Open questions

Recorded for counsel / security sign-off (not resolved in Wave 5 docs):

1. Legal classification of offline possession of transfer intents
   (ADR-0049).
2. Duties of borrowed-link helpers — carrier vs payment intermediary.
3. Device key custody: secure element vs HSM/KMS vs software simulation
   (**ADR-0051 — decision deferred**).
4. PQ cutover coordination with platform CryptoSuite migration (ADR-0050,
   ADR-0025).
5. Corridor and licence enablement per jurisdiction (Chunk 161 operating scope).
6. Minimum transport MTU matrix per shipped hardware profile.