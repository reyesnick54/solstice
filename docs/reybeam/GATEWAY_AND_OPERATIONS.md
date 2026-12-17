# ReyBeam gateway and operations (Wave 5)

Wave 5 describes how **services and gateways** must compose ReyBeam without
becoming a second authority plane. On `main`, HTTP routes for ReyBeam may be
minimal or absent; this document is the binding integration contract.

## Thin transport rule

Gateways and service facades are **thin transport**:

1. Authenticate the caller (SunRey Identity).
2. Validate and parse ReyBeam domain types (`@solstice/reybeam`).
3. Persist durable state through `packages/persistence` adapters.
4. For money movement: build `ActionIntent`, call Kernel `submit`, verify
   Execution Authority, call `Ledger.postJournal` — **only** through
   `services/accounts` (or payments owners where applicable).
5. Seal outcomes in the Evidence Vault.

They **never**:

- Post journals directly.
- Issue or forge Execution Authority.
- Catch Kernel `BLOCK` / `HOLD` and proceed.
- Open live BLE, NFC, push, or bank connections without a registered live
  capability and `assertLiveCapabilityActive` in declared adapter files.

## Layer map

```
[Device / simulator]
        │ opaque frames
        ▼
[Transport adapter]  ── simulation metadata, no business rules
        │
        ▼
[Gateway / BFF service]  ── authn, idempotency, orchestration
        │
        ├──► packages/reybeam (pure validate / state machines)
        │
        ├──► packages/persistence/src/reybeam (durable)
        │
        └──► services/accounts (Kernel + ledger)  ── only financial mutation
```

## Settlement orchestration

Integration must record `ReyBeamWave2SettlementAttempt` fields matching
`packages/reybeam/src/settlement/wave2-path.ts`:

1. `MATERIALIZE_ACTION_INTENT`
2. `KERNEL_SUBMIT`
3. `KERNEL_DECISION`
4. `VERIFY_EXECUTION_AUTHORITY`
5. `LEDGER_POST_JOURNAL`

`HOLD`, `BLOCK`, `DEFER`, and `REQUIRE_MANUAL_REVIEW` seal evidence and post
**nothing**.

`ReyBeamSettlementPort` (`transport/settlement-port.ts`) is the domain seam
relays call; the **implementation** of that port lives outside `packages/reybeam`
and must delegate to accounts/Kernel.

## Operations and hardening

### Release gates

Before promoting simulation builds:

- `evaluateReyBeamWave3ReleaseGate` — no live radio/network; canonical
  settlement path; stable envelope digest trace.
- `evaluateReyBeamWave4MessagingReleaseGate` — E2E encryption; no plaintext at
  relay/global planes; no unapproved sender delivery.

### Live capability posture

Check `reybeam-offline-transfer` and `reybeam-offline-messaging` in
`packages/config/src/live-capabilities.ts`. Both are `LICENSE_REQUIRED` with
empty `adapterFiles`.

### Observability

Log transport milestones and durable evidence ids. Do not log message
plaintext, device private keys, or Execution Authority signatures.

### Runbook hooks (simulation)

| Symptom | Check |
| --- | --- |
| Stuck outbound bundle | `reybeam.bundle_queue` row state (see Persistence) |
| Duplicate delivery | `reybeam.dedup_index` / mailbox dedup |
| Settlement loop | Wave 2 attempt flags vs Kernel decision in evidence |
| Quarantine growth | `reybeam.quarantine` + `reybeam:object.quarantined` seals |

## Related documentation

- [Engineering handbook](./ENGINEERING_HANDBOOK.md)
- [Persistence](./PERSISTENCE.md)
- [Definition of done](./DEFINITION_OF_DONE.md)