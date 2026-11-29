# SFF3-030 PRISM treasury risk operational runbooks (simulation)

These runbooks support engineering rehearsal only. They do not authorize live fund movement, minting, or customer withdrawal restrictions without separate lawful governance.

## Native liquidity crisis

1. Pull `GET /api/v1/prism/treasury-risk/dashboard`.
2. Confirm `nativeLiquidityCoverage` and segregated customer obligations.
3. Review Helios mitigation recommendations (advisory only).
4. Escalate to human treasury and compliance; do not auto-suspend customer withdrawals to defend native prices.

## Payment provider failure

1. Identify concentration slices for `PAYMENT_INSTITUTION` / `SETTLEMENT_PROVIDER`.
2. Run scheduled stress suite; inspect `PAYMENT_PROVIDER_INSOLVENCY` scenario outcomes.
3. Apply `SUSPEND_PAYMENT_ROUTE` response only through governed controls.

## Stablecoin settlement disruption

1. Review `STABLECOIN_DEPEG` and `STABLECOIN_REDEMPTION_SUSPENSION` stress reports.
2. Validate PRISM sovereign asset firewall still blocks unauthorized native mint paths.
3. Increase settlement reserves only via Kernel-gated treasury actions.

## Market-maker failure

1. Inspect `MAJOR_MARKET_MAKER_WITHDRAWAL` projected losses.
2. Confirm market-maker losses cannot trigger monetary issuance (no mint capability in SFF3-030 engine).
3. Reduce new market-making commitments per Helios recommendation.

## Corporate treasury loss

1. Review capital adequacy snapshot and loss budget utilization.
2. Do not interpret internal metrics as regulatory capital compliance.
3. Document evidence references from stress report in the Evidence Vault.

## Bank settlement disruption

1. Evaluate `BANKING_PARTNER_UNAVAILABLE` and fiat settlement coverage.
2. Reallocate corporate liquidity only through authorized treasury workflows.

## Unresolved customer payout

1. Separate customer segregated obligations from corporate cash in dashboard.
2. Prioritize lawful customer payout processing; corporate treasury stress must not commingle customer assets.

## Custody discrepancy

1. Trigger reassessment on `atlas_reconciliation_exception` events.
2. Execute `CUSTODY_RECONCILIATION_DISCREPANCY` stress scenario.
3. Seal updated exposure snapshot to Evidence Vault.