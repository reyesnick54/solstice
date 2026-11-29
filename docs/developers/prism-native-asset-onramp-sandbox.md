# PRISM native asset on-ramp sandbox

Use the Consumer BFF on-ramp routes under `/api/v1/onramp/*` in simulation.

## Typical USD → SR flow

1. `POST /api/v1/onramp/funding` with `path: DOMESTIC_BANK_TRANSFER`, `currency: USD`, `amountMinor`.
2. `POST /api/v1/onramp/funding/{fundingId}/instructions`
3. `POST /api/v1/onramp/funding/{fundingId}/confirm` — credits fiat only (no native mint).
4. `POST /api/v1/onramp/purchases` with `targetNativeAsset: SUNREY`.
5. `POST /api/v1/onramp/purchases/{purchaseId}/quote`
6. `POST /api/v1/onramp/purchases/{purchaseId}/confirm` with `acceptReversalRisk: true` when funding came from a reversible rail (card).

## Card reversal guard

Card funding marks the ledger balance with a reversible component. Purchases require `acceptReversalRisk: true` in the confirm body; otherwise the orchestrator returns `REVERSAL_RISK_NOT_ACCEPTED`.

## Prohibited assets

`targetNativeAsset` must be `SUNREY` or `MOONREY`. Requests for `BTC`, `ETH`, or other symbols receive `PROHIBITED_NATIVE_ASSET`.