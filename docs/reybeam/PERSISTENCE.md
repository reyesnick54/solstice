# ReyBeam persistence

Durable ReyBeam state lives in the **customer** database under schema
`reybeam`. It is **not** a ledger, mint, or journal store.

## Migrations

| Migration | Purpose |
| --- | --- |
| `db/customer/migrations/V076__reybeam_durable.sql` | Inbox, outbox, dedup, pending receipt, quarantine |
| `db/customer/migrations/V077__reybeam_bundle_queue.sql` | Store-and-forward bundle queue |
| `db/customer/migrations/V078__reybeam_identity_mailbox.sql` | Wave 4 identity mailbox |

Schema comment (V076): *"ReyBeam offline durable state. Not a journal, mint,
or canonical ledger."*

## TypeScript adapters

| Module | Role |
| --- | --- |
| `packages/persistence/src/reybeam/pg-durable-stores.ts` | Inbox/outbox/dedup/quarantine PostgreSQL ports |
| `packages/persistence/src/reybeam/pg-mailbox-store.ts` | Identity mailbox delivery |
| `packages/persistence/src/reybeam/evidence-vault-port.ts` | `createReyBeamEvidenceVaultPort` → canonical vault |

Domain port types originate in `packages/reybeam/src/durable/` and
`packages/reybeam/src/durable/relational/`.

## Evidence binding

`createReyBeamEvidenceVaultPort` maps `ReyBeamDurableEvidenceSealInput` to
`EvidenceVault.seal` without creating a second vault. Payloads include
`object_id`, `object_key`, `envelope_digest`, and `observed_at`.

## Integrity and recovery

- Atomic accept: `acceptReyBeamIngressAtomic` (see
  `tests/persistence/reybeam-durable.test.ts`).
- Corruption surfaces as `ReyBeamDurableCorruptionError` — operators must not
  silently repair ledger-affecting rows in SQL; reconcile via domain recovery
  ports.
- `customer_app` role: grants exclude `TRUNCATE`; `DELETE` restricted on most
  tables (see migration grants).

## Tests

```bash
npm run test:persistence
```

Filters: `tests/persistence/reybeam-durable.test.ts`,
`tests/persistence/reybeam-mailbox.test.ts`,
`packages/persistence/src/reybeam/reybeam-evidence.test.ts`.

## Related

- [Engineering handbook](./ENGINEERING_HANDBOOK.md)
- [Gateway and operations](./GATEWAY_AND_OPERATIONS.md)