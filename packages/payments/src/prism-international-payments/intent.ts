import { commitCanonical } from '../../../sunrey-chain/src/hash.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import type { Money } from '../../../money/src/money.ts';
import { INTERNATIONAL_PAYMENT_INTENT_SCHEMA } from './constants.ts';
import type {
  BeneficiaryIdentityRef,
  ComplianceEvidenceBundle,
  InternationalPaymentIntent,
  SenderIdentityRef,
} from './types.ts';

export type CreateInternationalPaymentIntentInput = {
  readonly sender: SenderIdentityRef;
  readonly beneficiary: BeneficiaryIdentityRef;
  readonly sourceFinancialAccountRef: string;
  readonly sourceCurrency: string;
  readonly sourceAmount: Money;
  readonly destinationCurrency: string;
  readonly minimumAcceptableDestinationMinor: bigint;
  readonly transactionPurpose: string;
  readonly deliveryPreference: 'STANDARD' | 'EXPEDITED';
  readonly maximumFeesMinor: bigint;
  readonly fxQuotationRef: string | null;
  readonly complianceEvidence: ComplianceEvidenceBundle;
  readonly authorizationRef: string | null;
  readonly expiresAt: string;
  readonly intentSeed?: string;
};

export function createInternationalPaymentIntent(
  input: CreateInternationalPaymentIntentInput,
): InternationalPaymentIntent {
  const intentId = commitCanonical({
    domain: INTERNATIONAL_PAYMENT_INTENT_SCHEMA,
    sender: input.sender.customerId,
    account: input.sourceFinancialAccountRef,
    seed: input.intentSeed ?? input.authorizationRef ?? 'draft',
  });
  return Object.freeze({
    schemaVersion: INTERNATIONAL_PAYMENT_INTENT_SCHEMA,
    intentId,
    sender: Object.freeze({ ...input.sender }),
    beneficiary: Object.freeze({ ...input.beneficiary }),
    sourceFinancialAccountRef: input.sourceFinancialAccountRef,
    sourceCurrency: input.sourceCurrency,
    sourceAmount: input.sourceAmount,
    destinationCurrency: input.destinationCurrency,
    minimumAcceptableDestinationMinor: input.minimumAcceptableDestinationMinor,
    transactionPurpose: input.transactionPurpose,
    deliveryPreference: input.deliveryPreference,
    maximumFeesMinor: input.maximumFeesMinor,
    fxQuotationRef: input.fxQuotationRef,
    complianceEvidence: Object.freeze({ ...input.complianceEvidence }),
    authorizationRef: input.authorizationRef,
    expiresAt: asUtcInstant(input.expiresAt),
  });
}

export function intentIsExpired(intent: InternationalPaymentIntent, now: string): boolean {
  return asUtcInstant(now) > intent.expiresAt;
}