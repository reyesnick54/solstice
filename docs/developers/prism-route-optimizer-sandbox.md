# PRISM route optimizer — sandbox examples

All examples use **simulated** USD→SAR corridors. They do not represent live market pricing or corridor availability.

```typescript
import { sandboxOptimizePaymentRoute, ROUTE_OPTIMIZATION_PREFERENCES } from '@solstice/payments/prism-route-optimizer';

const balanced = sandboxOptimizePaymentRoute({
  sourceAmountMinor: 10_000_00n,
  sourceCurrency: 'USD',
  destinationCurrency: 'SAR',
  preference: ROUTE_OPTIMIZATION_PREFERENCES.BALANCED,
});

console.log(balanced.result.recommendation?.recommendedPath.pathId);
console.log(balanced.disclaimer);
```

## Institution preferences

- `LOWEST_TOTAL_COST`
- `FASTEST_ELIGIBLE_SETTLEMENT`
- `HIGHEST_SETTLEMENT_RELIABILITY`
- `MAXIMUM_DESTINATION_AMOUNT`
- `LOWEST_COUNTERPARTY_CONCENTRATION`
- `BALANCED`

## Negative scenarios (simulation graph)

The built-in graph includes edges for provider outage, expired FX quotes, thin liquidity, and prohibited jurisdiction combinations — each rejected by deterministic eligibility before optimization.