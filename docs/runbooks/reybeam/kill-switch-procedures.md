# Runbook — ReyBeam kill-switch procedures

Simulation only. There is no global destructive off switch.

## Catalog

```bash
npm run reybeam:ops -- kill-switches
```

Domain catalog is defined in `packages/reybeam/src/ops/kill-switches.ts`. Each entry
sets `agentRuntimeCanEngage: false` and `controlRoomCanEngage: false`.

| Domain | Live capability | Typical scope |
| --- | --- | --- |
| `REYBEAM_OFFLINE_TRANSFER` | `reybeam-offline-transfer` | Settlement ingress, corridor |
| `REYBEAM_OFFLINE_MESSAGING` | `reybeam-offline-messaging` | Mailbox, federation relay |
| `REYBEAM_RELAY_MESH` | (transport policy) | Store-and-forward, borrowed link |
| `REYBEAM_SETTLEMENT_INGRESS` | `reybeam-offline-transfer` | Kernel submit / EA verify |

## Engage (human operator + infrastructure)

1. Identify blast radius (one domain scope only).
2. Engage the halt through the gateway capability registry — not through agent tools.
3. Confirm `ENVIRONMENT` remains `simulation` and no `LIVE_*` flag flipped in `packages/config/src/flags.ts`.
4. Seal evidence for the engage action.

## Disengage

1. Confirm root cause mitigated (dedup tombstone, quarantine cleared, or ledger reconciliation plan accepted).
2. Remove halt in infrastructure; rerun smoke:

```bash
npm run reybeam:ops -- status
npm test --workspace=@solstice/reybeam
```

Never disengage by posting compensating journals without Kernel ALLOW.