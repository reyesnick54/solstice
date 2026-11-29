import { objectCommitmentId } from '@solstice/sff-shared-foundations';

import { peiHidingPayloadCommitment } from './crypto.ts';
import { canonicalEconomicTermsCommitment } from './economic-terms.ts';
import type { CanonicalEconomicTerms } from './types.ts';

export type NexusEconomicInvoiceMessage = {
  readonly messageId: string;
  readonly messageKind: 'INVOICE' | 'SETTLEMENT_RECEIPT';
  readonly senderIdentityRef: string;
  readonly recipientIdentityRef: string;
  readonly issuedAt: string;
  readonly bodyCommitmentId: string;
  readonly termsCommitmentId: string;
  readonly ciphertextRef: string;
};

export function buildInvoiceMessage(input: {
  readonly messageId: string;
  readonly senderIdentityRef: string;
  readonly recipientIdentityRef: string;
  readonly issuedAt: string;
  readonly invoicePayloadUtf8: string;
  readonly hidingSalt: string;
  readonly terms: CanonicalEconomicTerms;
}): NexusEconomicInvoiceMessage {
  const bodyCommitmentId = peiHidingPayloadCommitment(input.hidingSalt, input.invoicePayloadUtf8);
  const termsCommitmentId = canonicalEconomicTermsCommitment(input.terms);
  return Object.freeze({
    messageId: input.messageId,
    messageKind: 'INVOICE',
    senderIdentityRef: input.senderIdentityRef,
    recipientIdentityRef: input.recipientIdentityRef,
    issuedAt: input.issuedAt,
    bodyCommitmentId,
    termsCommitmentId,
    ciphertextRef: `cipher:sim:${input.messageId}`,
  });
}

export function buildSettlementReceiptMessage(input: {
  readonly messageId: string;
  readonly senderIdentityRef: string;
  readonly recipientIdentityRef: string;
  readonly issuedAt: string;
  readonly settlementDigest: string;
}): NexusEconomicInvoiceMessage {
  return Object.freeze({
    messageId: input.messageId,
    messageKind: 'SETTLEMENT_RECEIPT',
    senderIdentityRef: input.senderIdentityRef,
    recipientIdentityRef: input.recipientIdentityRef,
    issuedAt: input.issuedAt,
    bodyCommitmentId: objectCommitmentId('SFF_NEXUS_ECONOMIC_MESSAGE_V1', {
      kind: 'SETTLEMENT_RECEIPT',
      settlementDigest: input.settlementDigest,
    }),
    termsCommitmentId: objectCommitmentId('SFF_NEXUS_ECONOMIC_MESSAGE_V1', {
      kind: 'RECEIPT_TERMS',
      messageId: input.messageId,
    }),
    ciphertextRef: `cipher:sim:receipt:${input.messageId}`,
  });
}