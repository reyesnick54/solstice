# @solstice/reybeam

ReyBeam is an offline messaging and money-transfer product. This package is the
canonical **domain-only** owner for ReyBeam contracts and pure logic.

## Wave 0–5 scope

Wave 0 delivered scaffolding; Wave 1 adds durable accept, commit-gated receipt
issuance, inbox/receipt state, crash-injection hooks, and a seeded fault simulator
with property tests under `src/durable/` and `src/testing/fault-sim.ts`
(domain ports only — persistence adapters live in `packages/persistence`).

Wave 4 wires mailbox, threads, federation, request-money, and borrowed-link settlement
in `src/messaging/` with end-to-end coverage in `tests/messaging-flow.test.ts`. Money
still settles only through the Wave 2 Kernel → Execution Authority → ledger path.

Wave 3 adds simulation-only transport under `src/transport/`: store-and-forward,
borrowed-link relay, wire-frame and relay-object fragmentation, BLE framing/relay
policy, the transport conformance suite (`conformance-suite.ts`), Wave 3 release
gates (`release-gate.ts`), and deterministic simulators under `src/testing/`
(including `ble-simulator.ts` and `sim-relay-mesh.ts`). CI coverage includes
`tests/transport-conformance.test.ts`, `tests/transport-release-gate.test.ts`, and
`tests/reybeam-relay-chain-settlement.test.ts`. Money still settles only through
integrations that call the Compliance Kernel and canonical ledger.

Wave 4 adds simulation-only messaging under `src/messaging/`: end-to-end encrypted
message envelopes (Wave 0 COSE helpers), delivery-vs-read semantics, approved-sender
consent, Sovereign Cell federation residency, global-plane content rules, the messaging
conformance suite (`messaging/conformance-suite.ts`), Wave 4 release gates
(`messaging/release-gate.ts`), and the deterministic simulator
`src/testing/messaging-simulator.ts`. CI coverage includes
`tests/messaging-conformance.test.ts` and `tests/messaging-release-gate.test.ts`.
Money requests are messages only; settlement remains on the Wave 2 Kernel path.

Wave 5 adds operational runbooks under `docs/runbooks/reybeam/`, the simulation
DR drill (`npm run reybeam:dr-drill`), kill-switch catalog, double-spend recovery
planning, partition assessment, and regulator / auditor read-only transfer evidence
export in `src/ops/` (CLI `npm run reybeam:ops`).

Wave 5 also adds simulation-only experience read projections under `src/experience/` and
thin GET routes on the platform API at `/api/v1/experience/reybeam/*` (mailbox,
threads, delivery/receipt state, money-request inbox, and offline-reserve wallet
status). Reads never post journals or issue Execution Authority.

Wave 5 adds the offline gateway harness (`src/wave5/offline-gateway.ts`), full-stack
conformance (`tests/full-stack.test.ts`), and the master release gate aggregating Wave 1–4
checks plus simulation posture, monetary safety, and infrastructure kill-switch probes
(`src/wave5/master-release-gate.ts`, `tests/master-release-gate.test.ts`).

- Types and pure functions exported from `src/index.ts`
- No transport, network, database, or filesystem access from this package
- No account opening, ledger journals, or money movement
- No Execution Authority issuance or Kernel submission from this package

Wave 5 adds regulator / auditor **read-only** transfer evidence export under
`src/ops/evidence-export/`: reconstruct Proof-Carrying Financial Event chains from
the WORM Evidence Vault with indices for customer, transaction, jurisdiction, and
policy version. Export never seals or mutates vault records; durable binding lives
in `packages/persistence/src/reybeam/evidence-vault-port.ts`.

Financial state changes remain owned by the Compliance Kernel, signed Execution
Authority, canonical ledger, and Evidence Vault. Services and adapters compose
those owners in later waves; they do not reimplement them.

## Architecture

- Canonical owner: `packages/reybeam` (see `docs/architecture/manifest.json`)
- Component / protected capability id: `reybeam` (inactive; live adapters use `reybeam-offline-transfer` and `reybeam-offline-messaging`, both `LICENSE_REQUIRED`)
- Imports must not reach `services/*`, `packages/ledger`, or Execution Authority issuers

## Wave 5 documentation

Engineering handbook, gateway contract, persistence notes, regulatory control
matrix, and definition of done:

[`docs/reybeam/README.md`](../../docs/reybeam/README.md)

## Development

```bash
npm test --workspace=@solstice/reybeam
```

Repository CI also typechecks this package via the root `tsconfig.json` include.