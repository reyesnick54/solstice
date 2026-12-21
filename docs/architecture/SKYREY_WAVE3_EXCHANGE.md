# SkyRey Wave 3 — Exchange, custody, and market data (testnet rehearsal)

**Legal review state:** `RESEARCH_REQUIRED` (not counsel advice)

Wave 3 proves the SkyRey path on the canonical SunRey Exchange, custody simulation, market
data, and surveillance on **development, simulation, and testnet profiles only**. Fiat quoted
legs use **`SIMULATION_USD` only**. Civic sources, claims, and the verification gate remain
Waves 4–6.

## Markets and listing governance

| Simulation pair | Market id | Base | Quote |
| --- | --- | --- | --- |
| SKY/SUN | `market:skyrey-coin-sunrey-coin-native` | `SKYREY_COIN` | `SUNREY_COIN` |
| SKY/MOON | `market:skyrey-coin-moonrey-coin-native` | `SKYREY_COIN` | `MOONREY_COIN` |
| SKY/USD (sim) | `market:skyrey-coin-usd-simulation` | `SKYREY_COIN` | `SIMULATION_USD` |

Listing uses existing `evaluateListingGovernance` with closed-native admission
(`packages/sunrey-exchange/src/closed-native-economy/listing.ts`) and
`NATIVE_TRADING_ALLOWLIST_IDS` in `packages/sunrey-chain/src/closed-native-economy/types.ts`.
SkyRey instruments must be **spot `DIGITAL_ASSET` only** (`packages/sunrey-exchange/src/skyrey/trading-guards.ts`):
no futures, options, perpetuals, margin, lending, leverage, or index products with SkyRey as
underlying, collateral, or settlement asset.

Ticker status for all natives remains **`NOT_ASSIGNED`**.

## Order and settlement flow

1. **Emission** — Wave 2 `EMIT_EPOCH` v2 under `skyrey.emission.params.testnet.v3` (frozen).
2. **Challenge hold** — `LockPurpose::ChallengeHold`; only **released (available)** SkyRey may
   be reserved for Exchange or custody.
3. **Custody deposit** — `SKYREY_COIN` added to `packages/custody/src/native-assets.ts`
   (simulation / testnet rehearsal only).
4. **Exchange match** — PRISM native liquidity configs
   (`packages/sunrey-exchange/src/prism-native-liquidity/markets.ts`).
5. **On-chain DVP** — `ExchangeSettlementV1` via `packages/sunrey-chain/rust/crates/native-assets/src/settlement.rs`
   and the TypeScript `AlphaExchangeClearingChain` port (`packages/sunrey-chain/src/exchange-clearing/`).
6. **Withdrawal** — transfer of available SkyRey from custody rail back to chain-held address.

Fee legs must credit only the canonical exchange fee book (`SUNREY.EXCHANGE.FEES`); third-party
fee recipients are rejected in rehearsal guards.

## Custody

Native custody asset ids: `SUNREY_COIN`, `MOONREY_COIN`, `SKYREY_COIN`. Challenge-held SkyRey
never deposits or withdraws. Live customer custody remains behind `skyrey-custody-live`
(`LICENSE_REQUIRED`, inactive).

## Surveillance and market data

Deterministic alerts from `observeNativeLiquidityMarket`
(`packages/sunrey-exchange/src/prism-native-liquidity/surveillance.ts`) over simulation market
snapshots. Explorer display uses registry-driven descriptors
(`packages/sunrey-explorer/src/taxonomy.ts`, `packages/sunrey-chain/src/protocol/assets.ts`
`NATIVE_ASSET_DESCRIPTORS`).

## Kernel gating and I1 at the Exchange

- CIP policy facts: `packages/civic-integrity/src/policy/facts.ts` — `SKYREY_EXCHANGE_ORDER`
  allows **simulation / testnet** when `skyrey-exchange-live-trading` is inactive.
- Kernel pack: `packages/kernel/src/policy/skyrey-civic-pack-rules.ts`.
- **I1:** listing, fees, quotes, and clearance must not reference civic scores, measures, or lens
  outputs (`docs/architecture/SKYREY_SCORE_BLINDNESS.md`). Trading guards block civic-measure
  instrument ids.

## Qualification and results

| Artifact | Location |
| --- | --- |
| Four-validator chain + hold rejection | `packages/sunrey-chain/rust/crates/node/tests/skyrey_protocol.rs` (`skyrey_wave3_preconditions_hold_blocks_exchange_lock`) |
| TypeScript Exchange rehearsal | `tests/skyrey-wave3-exchange-rehearsal-lib.ts` |
| Tests | `tests/skyrey-wave3-exchange-rehearsal.test.ts` |
| Offline demo | `npm run demo:skyrey-exchange` |

After each rehearsal step: mirrored validator state roots match; Exchange, custody, and chain
supply books reconcile; SkyRey emission-only supply identity holds.

Rejected uniformly (see `runSkyreyExchangeAttackBattery`): trading or withdrawing
challenge-held SkyRey; mainnet-profile trading; third-party settlement fee legs; SkyRey
derivatives; instruments referencing civic measures; development-parameter emission on
testnet.

## `LICENSE_REQUIRED` (unchanged)

| Capability | Posture |
| --- | --- |
| `skyrey-native-asset-mainnet` | inactive |
| `skyrey-exchange-live-trading` | inactive |
| `skyrey-custody-live` | inactive |
| `skyrey-civic-source-connectors` | inactive (Waves 4–6) |

Wave 3 does not activate live trading or mainnet SkyRey issuance.