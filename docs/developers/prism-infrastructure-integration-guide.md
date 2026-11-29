# PRISM infrastructure integration guide (simulation)

For banks, payment providers, merchants, and regulated financial partners integrating with SunRey PRISM **sandbox** mechanics.

## Canonical authorities

- **Withdrawals:** route through `PrismWithdrawalOrchestrator` — do not add parallel payout engines.
- **Refunds:** emit `RefundAndReturnInstruction` via `buildRefundAndReturnInstruction`; preserve original funding class.
- **Recovery:** compose with `packages/payments/src/atlas/settlement-resilience` — no universal external rollback.
- **Ledger effects:** only `services/accounts` with Kernel-issued Execution Authority.

## Provider onboarding

1. Register a `FinancialRailAdapter` under `packages/payments/src/prism-universal-rail` (simulation).
2. For stablecoin settlement, use `packages/payments/src/prism-external-stablecoin-settlement` instrument configuration.
3. Bind finality profiles via `packages/payments/src/prism-cross-rail-settlement`.
4. Expose webhooks through authenticated ingestion ports; never treat provider ACK as ledger authority.

## Merchant and refund flows

- Merchant refunds use `MERCHANT_REFUND` or `PROVIDER_PAYMENT_RETURN` reason kinds.
- Chargebacks use `CARD_CHARGEBACK` with explicit approvals.
- Native asset cancellations before finality are distinct from post-finality compensation.

## Operational controls

Restrictions require lawful basis, proportionality note, authorization reference, and documentation reference. Arbitrary withdrawal freezes to support native prices are rejected by policy.

## Production activation

Production requires provider certification, counsel-confirmed corridors, independent security review, and explicit ceremony authorization. This guide does not enable `LIVE_*` flags.