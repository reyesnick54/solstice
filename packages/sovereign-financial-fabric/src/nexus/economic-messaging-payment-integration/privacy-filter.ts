import type { EmpDecryptedPayload, NexusEconomicMessageEnvelope } from '../economic-message-protocol/types.ts';
import { extractFinancialTermsFromPayload } from './financial-terms.ts';
import type { PrivacyAwareFinancialSlice } from './types.ts';

export function buildPrivacyAwareFinancialSlice(input: {
  readonly envelope: NexusEconomicMessageEnvelope;
  readonly decryptedPayload: EmpDecryptedPayload | undefined;
  readonly fundingSourceRef: string;
  readonly proofOfEconomicIntentRef: string | null;
}): PrivacyAwareFinancialSlice | null {
  if (!input.decryptedPayload) {
    return null;
  }
  const terms = extractFinancialTermsFromPayload(input.envelope, input.decryptedPayload, input.fundingSourceRef);
  if (!terms) {
    return null;
  }
  return Object.freeze({
    correlationId: input.envelope.correlationId,
    messageType: input.envelope.messageType,
    extractedTerms: terms,
    proofOfEconomicIntentRef: input.proofOfEconomicIntentRef,
    excludesConversationPlaintext: true,
  });
}