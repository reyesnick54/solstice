import { objectCommitmentId, protocolRecordToCanonical } from '@solstice/sff-shared-foundations';

import {
  VER_DISCLOSURE_DOMAIN,
  VER_DISCLOSURE_FIELDS,
  VER_FORBIDDEN_DISCLOSURE_KEYS,
  type VerDisclosureProfile,
} from './constants.ts';
import type { VerDisclosedReceipt, VerifiedEconomicReceipt } from './types.ts';

const FORBIDDEN_KEY_SET = new Set(VER_FORBIDDEN_DISCLOSURE_KEYS);

function scanForbidden(value: unknown, path: string[]): string[] {
  const violations: string[] = [];
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEY_SET.has(key as (typeof VER_FORBIDDEN_DISCLOSURE_KEYS)[number])) {
        violations.push([...path, key].join('.'));
      }
      violations.push(...scanForbidden(nested, [...path, key]));
    }
  }
  return violations;
}

export function assertVerDisclosurePrivacySafe(value: unknown): void {
  const violations = scanForbidden(value, []);
  if (violations.length > 0) {
    throw new Error(`VER disclosure contains forbidden sensitive fields: ${violations.join(', ')}`);
  }
}

export function canDiscloseVerProfile(profile: VerDisclosureProfile, requestedFields: readonly string[]): boolean {
  const allowed = new Set(VER_DISCLOSURE_FIELDS[profile]);
  return requestedFields.every((field) => allowed.has(field));
}

export function buildVerDisclosedReceipt(input: {
  readonly profile: VerDisclosureProfile;
  readonly receipt: VerifiedEconomicReceipt;
  readonly disclosedAt: string;
  readonly extraRequestedFields?: readonly string[];
}): VerDisclosedReceipt {
  const allowed = new Set(VER_DISCLOSURE_FIELDS[input.profile]);
  if (input.extraRequestedFields) {
    for (const field of input.extraRequestedFields) {
      if (!allowed.has(field)) {
        throw new Error(`DISCLOSURE_SCOPE_EXCEEDED:${field}`);
      }
    }
  }

  const source: Record<string, string | null> = {
    receiptId: input.receipt.receiptId,
    receiptClassification: input.receipt.receiptClassification,
    settlementClassification: input.receipt.settlementClassification,
    reconciliationClassification: input.receipt.reconciliationClassification,
    amountMinor: input.receipt.financialAmount.amountMinor,
    assetId: input.receipt.financialAmount.assetId,
    issuerIdentityRef: input.receipt.issuerIdentityRef,
    issuerSignatureHex: input.receipt.issuerSignatureHex,
    protocolVersion: input.receipt.protocolVersion,
    economicMessageRef: input.receipt.originalEconomicMessageRef,
    commercialAgreementRef: input.receipt.commercialAgreementRef,
    invoiceRef: input.receipt.invoiceRef,
    paymentRequestRef: input.receipt.paymentRequestRef,
    proofOfEconomicIntentRef: input.receipt.proofOfEconomicIntentRef,
    actionIntentRef: input.receipt.actionIntentRef,
    executionAuthorizationRef: input.receipt.executionAuthorizationRef,
    settlementCapsuleRef: input.receipt.settlementCapsuleRef,
    settlementCertificateRef: input.receipt.settlementCertificateRef,
    financialTransactionRef: input.receipt.financialTransactionRef,
    deliveryEvidenceRefs: objectCommitmentId(VER_DISCLOSURE_DOMAIN, {
      refs: input.receipt.deliveryEvidenceRefs,
    }),
    evidenceCommitment: input.receipt.evidenceCommitment,
    correlationGraphCommitment: input.receipt.correlationGraphCommitment,
    createdAt: input.receipt.createdAt,
  };

  const disclosed: Record<string, string | null> = {};
  for (const field of allowed) {
    const raw = source[field];
    disclosed[field] = raw === undefined ? null : raw;
  }

  assertVerDisclosurePrivacySafe(disclosed);
  return Object.freeze({
    profile: input.profile,
    receiptId: input.receipt.receiptId,
    disclosedFields: Object.freeze(disclosed),
    disclosedAt: input.disclosedAt,
  });
}

export function discloseVerReceipt(
  profile: VerDisclosureProfile,
  receipt: VerifiedEconomicReceipt,
  disclosedAt: string,
): VerDisclosedReceipt {
  return buildVerDisclosedReceipt({ profile, receipt, disclosedAt });
}