# PRISM international payments — sandbox examples

All corridor pricing and availability labels are **simulation fixtures**.

```typescript
import {
  createPrismInternationalPaymentsService,
  createInternationalPaymentIntent,
  Money,
} from '@solstice/payments/prism-international-payments';

const intent = createInternationalPaymentIntent({
  sender: {
    customerId: 'cust-demo',
    legalEntityId: 'le_solstice_us_inc',
    verifiedAt: '2026-11-29T12:00:00.000Z',
  },
  beneficiary: {
    beneficiaryId: 'ben-1',
    verifiedReference: 'coord:hash',
    destinationCountry: 'DE',
    legalName: 'Demo Beneficiary',
  },
  sourceFinancialAccountRef: 'acct-1',
  sourceCurrency: 'USD',
  sourceAmount: Money.fromMinorUnits(500_00n, 'USD'),
  destinationCurrency: 'EUR',
  minimumAcceptableDestinationMinor: 1n,
  transactionPurpose: 'PERSONAL_TRANSFER',
  deliveryPreference: 'STANDARD',
  maximumFeesMinor: 50_00n,
  fxQuotationRef: 'fx-quote-demo',
  complianceEvidence: {
    evidenceRefs: ['ev-demo'],
    sanctionsCleared: true,
    amlCleared: true,
    travelRuleSatisfied: true,
    purposeCode: 'PERSONAL_TRANSFER',
  },
  authorizationRef: null,
  expiresAt: '2026-12-01T00:00:00.000Z',
});

const svc = createPrismInternationalPaymentsService({
  clock: { now: () => '2026-11-29T12:00:00.000Z' },
});
const payment = svc.beginPayment({
  idempotencyKey: 'demo-1',
  intent,
  corridorId: 'US-EU-USD-EUR',
});
const quoted = svc.planAndQuote(payment.orchestrationId);
```