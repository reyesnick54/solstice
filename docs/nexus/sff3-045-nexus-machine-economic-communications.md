# SFF3-045 — NEXUS Machine-to-Machine Economic Communications

## Owner

`packages/sovereign-financial-fabric/src/nexus/machine-economic-communications`

## Purpose

Enable authorized productive machines, infrastructure systems, and autonomous devices to
communicate structured economic information over NEXUS without conflating commercial
participation with physical machine control or financial settlement authority.

## Authority boundaries

- Machine messages are **not** Execution Authority and **do not** post ledger journals.
- Metered usage, completion, and settlement **references** are evidence inputs only.
- Signed machine messages authenticate origin; they **do not** prove physical delivery.
- Machines cannot mint MoonRey or SunRey or grant themselves commercial authority.
- Gateway adapters are economic-plane egress only; industrial control networks stay isolated.

## Components

| Component | Module |
|-----------|--------|
| Capability & posture | `constants.ts` |
| Profiles & mandates | `profile.ts`, `mandates.ts` |
| Message types & units | `message-types.ts`, `units.ts` |
| Signing & validation | `signing.ts`, `validation.ts` |
| Telemetry | `telemetry.ts`, `replay.ts` |
| Deduplication | `deduplication.ts` |
| Separation guards | `separation-guards.ts` |
| Economic state | `economic-state.ts` |
| Gateway adapters | `gateway/` |
| PEG / EAF / EMP bridge | `integration.ts` |
| Operator dashboard | `dashboard.ts` |
| Simulator | `simulator.ts`, `scenarios.ts` |

## Simulated gateway transports

| Transport | Mode | Trust assumption |
|-----------|------|------------------|
| MQTT | `MQTT_SIMULATED` | Operator-enrolled gateway; no PLC write-through |
| OPC UA | `OPC_UA_SIMULATED` | Read/economic-map only; safety interlocks blocked |
| HTTPS | `HTTPS_SIMULATED` | Signed economic egress; no public relay to OT network |

## Canonical reuse

- Chunk 45 `MachineEconomicIdentity` — referenced via `machineEconomyIdentityRef`
- SFF3-034 NEXUS SEI — `nexusEconomicIdentityRef`
- SFF3-039 EMP — bridged message types for human/agent negotiation
- Productive Economic Graph — evidence digest references (`pegNodeRef`)
- Economic Awareness Fabric — observation inputs with `mayMint: false`

## Tests

- `packages/sovereign-financial-fabric/src/nexus/machine-economic-communications/m2m.test.ts`
- `tests/sff3-045-nexus-machine-economic-communications.test.ts`
- `tools/architectural-linter/src/sff3-045-constitution.test.ts`