# PRISM Universal Financial Rail — sandbox examples

Simulation-only. Requires a signed Execution Authority in production paths; samples
use fixture authority ids.

## Registry

```ts
import { createPrismUniversalRailRuntime } from '../packages/payments/src/prism-universal-rail/orchestrator.ts';

const runtime = createPrismUniversalRailRuntime();
console.log(runtime.registry.version, runtime.registry.rails.length);
```

## Domestic USD funding

```ts
import { Money } from '../packages/money/src/money.ts';
import { adapterFor } from '../packages/payments/src/prism-universal-rail/orchestrator.ts';

const adapter = adapterFor(runtime, 'prism-sim-us-domestic-ach');
const result = await adapter!.initiateAuthorizedFunding({
  transactionId: 'demo-usd-1',
  authorizedPrincipal: 'user_demo',
  sourceFinancialAccount: 'ext:ach:demo',
  destinationReference: 'int:wallet:demo',
  amount: Money.fromMinorUnits(250_00n, 'USD'),
  currency: 'USD',
  quoteReference: null,
  reservationReference: null,
  complianceEvidenceRefs: ['KYC_TIER_1'],
  executionAuthorityId: 'ea_simulation_fixture',
  policyRef: 'policy.demo',
  idempotencyKey: 'demo-usd-1',
  correlationId: 'corr-demo-1',
});
```

## FX executable quote

```ts
const fx = adapterFor(runtime, 'prism-sim-fx');
const quote = await fx!.requestQuotation({
  railId: 'prism-sim-fx',
  sourceAmount: Money.fromMinorUnits(100_00n, 'USD'),
  destinationCurrency: 'EUR',
  indicativeOnly: false,
});
```

## External stablecoin → fiat finality (no native stablecoin balance)

Use rail `prism-sim-stablecoin-fiat-bridge`. Finality evidence always has
`ledgerAuthority: false`; reconcile before customer spendability.