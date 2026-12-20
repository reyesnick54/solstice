# SkyRey Wave 1 — native asset protocol (testnet)

**Legal review state:** `RESEARCH_REQUIRED` (not counsel advice)

Wave 1 registers **SkyRey Coin** (`SKYREY_COIN`) on SunRey Testnet 1, enforces
**`EMIT_EPOCH`** as the only issuance path, and refuses generic
`NATIVE_ASSET_ISSUE`, faucet issuance, skipped/repeated epochs, over-cap totals,
bad distribution roots, SkyRey fee payment, and any SkyRey operation on mainnet-profile
nodes until live capability `skyrey-native-asset-mainnet` is activated with licence
evidence.

## Delivered in Wave 1

| Area | Owner | Change |
| --- | --- | --- |
| Registry | `packages/sunrey-chain/rust/crates/native-assets` | `SKYREY_COIN` row; registry-driven asset iteration; local dev unchanged (SunRey/MoonRey only) |
| Operations | same | `EMIT_EPOCH` payload + transfer/lock/unlock/burn |
| Genesis | `packages/sunrey-chain/rust/crates/protocol` | Testnet 1 genesis includes `SKYREY_COIN` with zero supply |
| Execution | `packages/sunrey-chain/rust/crates/execution` | Native-asset application paths |
| Qualification | `crates/native-assets` (`skyrey_*` unit tests) | EMIT_EPOCH replay/gap/cap rejects, faucet/generic-issue refuses, ledger round-trip |
| Four-validator (S4) | `crates/node/tests/skyrey_protocol.rs` | WISE v3 epoch emission, holds, reversals, burns, attacks, determinism |
| Demo | `npm run demo:skyrey-testnet`, `npm run demo:skyrey-emission` | Offline qualification echo / epoch emission walkthrough |
| Golden | `crates/node/tests/genesis_golden.rs` | Local dev ledger SHA-256 unchanged |

## Golden roots (local development — SunRey/MoonRey consensus safety)

| Artifact | SHA-256 (canonical `NativeAssetLedger::development()` bytes) |
| --- | --- |
| Dual-asset ledger encoding | `610d4306d35be6b8debbf474174f037a1a7d650e37f1992412d9b9b28288cda5` |

## CIP binding

Emission is score-blind (I1). Subjects are institutions (I2). Wave 2+ adds WISE on testnet; Wave 6 adds the verification gate.

## Out of scope (later waves)

| Wave | Adds |
| --- | --- |
| **Wave 2** | WISE v2, challenge holds, settlement reversal, categorized burns, epoch supply reports (see `SKYREY_WAVE2_PROTOCOL.md`) |
| **Wave 3** | SunRey Exchange listing governance, custody, and simulation trading rails |
| **Waves 4–6** | Civic sources, verification gate, institutional subjects |

## How to run

```bash
cd packages/sunrey-chain/rust && cargo test -p sunrey-native-assets skyrey_
cd packages/sunrey-chain/rust && cargo test --test skyrey_protocol
cd packages/sunrey-chain/rust && cargo test --test genesis_golden
npm run demo:skyrey-testnet
npm run demo:skyrey-emission
```