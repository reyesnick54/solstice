# @solstice/reybeam

ReyBeam is an offline messaging and money-transfer product. This package is the
canonical **domain-only** owner for ReyBeam contracts and pure logic.

## Wave 0–3 scope

Wave 0 delivered scaffolding; Wave 1 adds durable accept, commit-gated receipt
issuance, inbox/receipt state, crash-injection hooks, and a seeded fault simulator
with property tests under `src/durable/` and `src/testing/fault-sim.ts`
(domain ports only — persistence adapters live in `packages/persistence`).

Wave 3 adds simulation-only transport ports, BLE framing/fragmentation/relay policy,
the transport conformance suite (`src/transport/conformance-suite.ts`), Wave 3 release
gates (`src/transport/release-gate.ts`), and the deterministic BLE simulator under
`src/testing/ble-simulator.ts`. CI coverage lives in `tests/transport-conformance.test.ts`
and `tests/transport-release-gate.test.ts`.

- Types and pure functions exported from `src/index.ts`
- No transport, network, database, or filesystem access from this package
- No account opening, ledger journals, or money movement
- No Execution Authority issuance or Kernel submission from this package

Financial state changes remain owned by the Compliance Kernel, signed Execution
Authority, canonical ledger, and Evidence Vault. Services and adapters compose
those owners in later waves; they do not reimplement them.

## Architecture

- Canonical owner: `packages/reybeam` (see `docs/architecture/manifest.json`)
- Component / protected capability id: `reybeam` (inactive; live adapters use `reybeam-offline-transfer` and `reybeam-offline-messaging`, both `LICENSE_REQUIRED`)
- Imports must not reach `services/*`, `packages/ledger`, or Execution Authority issuers

## Development

```bash
npm test --workspace=@solstice/reybeam
```

Repository CI also typechecks this package via the root `tsconfig.json` include.