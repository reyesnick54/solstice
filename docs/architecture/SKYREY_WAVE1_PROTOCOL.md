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
| Operations | same | `EMIT_EPOCH` payload + `SkyReyEpochAuthorizationV1`; transfer/lock/unlock/burn |
| Genesis | `packages/sunrey-chain/rust/crates/protocol` | Testnet 1 genesis includes `SKYREY_COIN` with zero supply |
| Execution | `packages/sunrey-chain/rust/crates/execution` | `ledger_for_genesis`, `encode_emit_epoch_bytes` |
| Qualification | `crates/native-assets` (`skyrey_*` unit tests) | EMIT_EPOCH replay/gap/cap rejects, faucet/generic-issue refuses, ledger round-trip |
| Demo | `npm run demo:skyrey-testnet` | Offline harness echo (test coins; runs `cargo test -p sunrey-native-assets skyrey_`) |
| Golden | `crates/node/tests/genesis_golden.rs` | Local dev ledger SHA-256 unchanged |

## Golden roots (local development — SunRey/MoonRey consensus safety)

| Artifact | SHA-256 (canonical `NativeAssetLedger::development()` bytes) |
| --- | --- |
| Dual-asset ledger encoding | `610d4306d35be6b8debbf474174f037a1a7d650e37f1992412d9b9b28288cda5` |

Four-validator consensus integration tests for SkyRey epoch emission are not yet
a dedicated node test target; Wave 1 qualification is the `skyrey_*` native-assets
suite plus `genesis_golden` for local-development ledger stability.

## CIP binding (unchanged from Wave 0)

Emission uses fixed epoch distribution files and caps in Wave 1; **no WISE
arithmetic** (no \(W_e\), \(\phi\), or civic scores). I1–I7 remain binding for
later waves.

## Out of scope (later waves)

| Wave | Adds |
| --- | --- |
| **Wave 2** | Categorized burns and epoch supply reports (#1103); `EMIT_EPOCH` v2 `CHALLENGE_HOLD` + `CIVIC_SETTLEMENT_REVERSAL` compensating burns |
| **Wave 3** | SunRey Exchange listing governance, custody, and simulation trading rails |
| **Waves 4–6** | Civic sources, verification gate, institutional subjects |

## How to run

```bash
cd packages/sunrey-chain/rust && cargo test -p sunrey-native-assets skyrey_
cd packages/sunrey-chain/rust && cargo test --test genesis_golden
npm run demo:skyrey-testnet
```
