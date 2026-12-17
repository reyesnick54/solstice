# Runbook — ReyBeam partition handling

Simulation only. Partitions are relay operating scopes, not ledger shards.

## 1. Assess

```bash
npm run reybeam:ops -- partition US-WEST US-EAST
npm run reybeam:ops -- partition US-WEST EU-CENTRAL open
```

Logic: `assessPartitionDelivery` in `packages/reybeam/src/ops/partition-handling.ts` with
`partitionHopAllowed` from `packages/reybeam/src/transport/relay-delegation.ts`.

| `action` | Operator response |
| --- | --- |
| `DELIVER_LOCAL` | Normal delivery |
| `RELAY_IF_DELEGATED` | Forward only within `allowed_partitions` and remaining hops |
| `QUEUE_STORE_AND_FORWARD` | No cross-partition relay; queue until contact |
| `PAUSE_CROSS_PARTITION` | Engage `REYBEAM_RELAY_MESH` scope; investigate delegation |

## 2. During partition

- Relays decrement `max_hops`; they never widen partition bounds.
- Store-and-forward bundles remain durable (`packages/reybeam/src/transport/store-and-forward.ts`).
- Settlement still requires Wave 2 Kernel path — transport milestones never post journals.

## 3. Heal

1. Restore connectivity or approve updated delegation out-of-band (not via agent runtime).
2. Run forward reconciliation:

```bash
npm test --workspace=@solstice/reybeam
npm run reybeam:dr-drill
```

## 4. Evidence

Seal partition engage/pause and resumption with correlation IDs. Related:
`docs/runbooks/consensus-partition-recovery.md` (chain; distinct authority).