# SFF3-038 — NEXUS distributed message replication (simulation)

Canonical owner: `packages/sovereign-financial-fabric/src/nexus/message-replication`.

## Scope

- `EncryptedMessageObject` with ciphertext integrity commitments and non-plaintext-derived references.
- Configurable replication with default target of three eligible replicas across distinct failure domains when policy permits.
- `ReplicationPlacementEngine` honoring residency, jurisdiction, participant preferences, and retention capability before optimization.
- `EncryptedAvailabilityManifest` with authenticated storage acknowledgements (point-in-time only).
- Availability verification, bounded repair, expiry enforcement, and partition reconciliation.
- At-least-once transport with endpoint deduplication for economic messages.
- Relay reliability metrics and operator service-quality views without automatic SR/MR compensation.

## Disclaimers

- Replication acknowledgements are not proof of continuous future availability.
- Distributed deletion cannot guarantee erasure of copies retained by malicious operators or authorized endpoints.

## Tests

- `packages/sovereign-financial-fabric/src/nexus/message-replication/message-replication.test.ts` (chaos A–M).
- `tests/sff3-038-nexus-message-replication.test.ts` (qualification).

## Benchmarks

`runNexusRelayFabricBenchmark()` reports in-process simulation latencies and documents infrastructure constraints. Targets (same-region p95 &lt; 500ms, inter-regional p95 &lt; 2s under defined test conditions) are evaluated against simulated relay timings on the host running tests, not live operator networks.