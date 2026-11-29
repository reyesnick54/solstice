# SFF3-048 — NEXUS multi-node sandbox deployment (simulation)

## Topology

| Node | Operator fixture | Region hint |
|------|------------------|-------------|
| relay-us-east-a | operator:relay-sim-us-east | us-east |
| relay-eu-central-a | operator:relay-sim-eu-central | eu-central |
| relay-ap-south-a | operator:relay-sim-ap-south | ap-south |

Control is **simulated**: all nodes run in-process in the qualification VM, not on independent operator hardware.

## Participants

- Human devices (MLS messaging fixtures)
- Enterprise EMP endpoints (invoice / contract)
- AI agent Helios evaluation paths
- Machine capacity offers

## Backup

Relay ciphertext stores support in-memory snapshot patterns in relay fabric and message replication packages. PostgreSQL durable inbox qualification is out of scope for this RC.

## Incident response

Report abuse to the simulation endpoint ref in governance policy. Suspend operators via `NexusNetworkGovernanceRegistry.suspendOperator` before revoking.

## Benchmarks

Run `runNexusReleaseCandidateBenchmarks({ targetConcurrentClients: 10000 })` for measured simulation results and honest VM caps in the readiness report.