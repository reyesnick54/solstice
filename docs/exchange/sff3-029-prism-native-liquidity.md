# SFF3-029 — PRISM Native Asset Liquidity and Market-Making Engine

## Owner

`packages/sunrey-exchange/src/prism-native-liquidity` (capability `sunrey-prism-native-liquidity`).

Extends the canonical Exchange (`matching.ts`, `ops/engine.ts`, `auction.ts`) and PRISM settlement boundaries (`packages/payments/src/prism*`). Does **not** introduce a second matcher, ledger, or live market-making path.

## Scope

- `NativeMarketConfiguration` for approved SunRey Coin and MoonRey Coin markets only
- Qualified `LiquidityProviderRegistry` and market-maker mandates (no price appreciation targets)
- `NativeLiquidityState` and liquidity-quality measurement (executable depth only)
- Institutional RFQ and periodic batch auction hooks
- Financial segregation between customer assets, treasury, and market-maker inventory
- Market surveillance and integrity safeguards (deterministic alerts)
- PRISM on/off-ramp quotation binding to executable depth
- Helios / Strategy Lab research surfaces (`shadowQuote`, replay) without treasury deployment
- ATLAS settlement certificate reconciliation bridge
- Operational dashboard aggregation
- Simulation scenarios **A–K** via `runPrismNativeLiquiditySimulationSuite`

## Posture

- `ENVIRONMENT=simulation`, `LIVE_EXCHANGE_ENABLED=false`, `PRODUCTION_MARKET_MAKING_ENABLED=false`
- Market-making losses cannot trigger native issuance (segregation firewall)
- Indicative quotes are not treated as executable liquidity

## Related

| Concern | Path |
|---------|------|
| CLOB matching | `packages/sunrey-exchange/src/matching.ts` |
| Institutional ops | `packages/sunrey-exchange/src/ops/` |
| PRISM rails | `packages/payments/src/prism-universal-rail/` |
| Surveillance detectors | `packages/market-surveillance/src/detectors.ts` |
| ATLAS MDCS | `packages/treasury/src/atlas/mdcs/` |