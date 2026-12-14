import { asUtcInstant, err, isUtcInstant, ok, type Result, type UtcInstant } from '@solstice/domain';

import {
  financialScopeRank,
  isFinancialReceiptScope,
  isIssuerAuthorizedForScope,
  isReceiptIssuerKind,
  isReceiptScope,
  strongestFinancialScope,
  type ReceiptIssuerKind,
  type ReceiptScope,
  FINANCIAL_RECEIPT_SCOPES,
} from './scope.ts';

const DIGEST_HEX = /^[0-9a-f]{64}$/;
const NON_EMPTY = /\S/;

export type TimeQuality = 'DEVICE_CLOCK' | 'NTP_SYNCED' | 'AUTHORITY_ATTESTED';

export const TIME_QUALITIES: readonly TimeQuality[] = [
  'DEVICE_CLOCK',
  'NTP_SYNCED',
  'AUTHORITY_ATTESTED',
] as const;

export type RetentionTerms = {
  readonly policy_id: string;
  readonly min_retention_until: UtcInstant | null;
};

export type ResultOrEvidenceReference =
  | { readonly kind: 'none' }
  | { readonly kind: 'evidence_ref'; readonly ref: string }
  | { readonly kind: 'outcome'; readonly outcome: string };

/** Outcomes that must not appear on transport receipts once a financial scope is established. */
export const FINANCIAL_DOWNGRADE_OUTCOMES = [
  'PAYMENT_REJECTED',
  'PAYMENT_REVERSED',
  'SETTLEMENT_REVERSED',
] as const;

export type FinancialDowngradeOutcome = (typeof FINANCIAL_DOWNGRADE_OUTCOMES)[number];

export type ScopedReceiptAuthentication = {
  readonly scheme: string;
  readonly public_key_id: string;
  readonly signature: string;
};

export type ScopedReceipt = {
  readonly receipt_id: string;
  readonly object_key: string;
  readonly envelope_digest: string;
  readonly issuer_identity: string;
  readonly authorized_scope: ReceiptScope;
  readonly issuer_sequence: string;
  readonly observation_time: UtcInstant;
  readonly time_quality: TimeQuality;
  readonly retention_terms: RetentionTerms;
  readonly result_or_evidence_reference: ResultOrEvidenceReference;
  readonly authentication: ScopedReceiptAuthentication;
};

export type ScopedReceiptStructureFailure = {
  readonly code: 'RECEIPT_STRUCTURE_INVALID';
  readonly reason: string;
};

export type ScopedReceiptAuthorizationFailure = {
  readonly code: 'RECEIPT_SCOPE_ISSUER_MISMATCH';
  readonly scope: ReceiptScope;
  readonly issuer_kind: ReceiptIssuerKind;
};

export type ScopedReceiptIngestFailure =
  | ScopedReceiptStructureFailure
  | ScopedReceiptAuthorizationFailure
  | { readonly code: 'STALE_ISSUER_SEQUENCE'; readonly issuer_identity: string; readonly scope: ReceiptScope }
  | { readonly code: 'FINANCIAL_OUTCOME_DOWNGRADE'; readonly established_scope: ReceiptScope; readonly receipt_id: string }
  | { readonly code: 'DUPLICATE_RECEIPT_ID'; readonly receipt_id: string };

export type EstablishedFinancialOutcome = {
  readonly scope: ReceiptScope;
  readonly receipt_id: string;
  readonly observation_time: UtcInstant;
};

export type ScopedReceiptAggregate = {
  readonly object_key: string;
  readonly receipts_by_id: ReadonlyMap<string, ScopedReceipt>;
  /** Latest receipt per issuer identity and scope (supports out-of-order ingest). */
  readonly latest_by_issuer_scope: ReadonlyMap<string, ScopedReceipt>;
  readonly financial_outcome: EstablishedFinancialOutcome | null;
};

export function emptyScopedReceiptAggregate(objectKey: string): ScopedReceiptAggregate {
  return {
    object_key: objectKey,
    receipts_by_id: new Map(),
    latest_by_issuer_scope: new Map(),
    financial_outcome: null,
  };
}

function issuerScopeKey(issuerIdentity: string, scope: ReceiptScope): string {
  return `${issuerIdentity}\u0000${scope}`;
}

function parseIssuerSequence(sequence: string): Result<bigint, ScopedReceiptStructureFailure> {
  if (!/^\d+$/.test(sequence)) {
    return err({
      code: 'RECEIPT_STRUCTURE_INVALID',
      reason: 'issuer_sequence must be a non-negative decimal integer string',
    });
  }
  return ok(BigInt(sequence));
}

function isTimeQuality(value: string): value is TimeQuality {
  return (TIME_QUALITIES as readonly string[]).includes(value);
}

function isDowngradeOutcome(outcome: string): outcome is FinancialDowngradeOutcome {
  return (FINANCIAL_DOWNGRADE_OUTCOMES as readonly string[]).includes(outcome);
}

export function validateScopedReceiptStructure(
  receipt: ScopedReceipt,
): Result<ScopedReceipt, ScopedReceiptStructureFailure> {
  if (!NON_EMPTY.test(receipt.receipt_id)) {
    return err({ code: 'RECEIPT_STRUCTURE_INVALID', reason: 'receipt_id is required' });
  }
  if (!NON_EMPTY.test(receipt.object_key)) {
    return err({ code: 'RECEIPT_STRUCTURE_INVALID', reason: 'object_key is required' });
  }
  if (!DIGEST_HEX.test(receipt.envelope_digest)) {
    return err({
      code: 'RECEIPT_STRUCTURE_INVALID',
      reason: 'envelope_digest must be a lowercase 64-char hex SHA-256 digest',
    });
  }
  if (!NON_EMPTY.test(receipt.issuer_identity)) {
    return err({ code: 'RECEIPT_STRUCTURE_INVALID', reason: 'issuer_identity is required' });
  }
  if (!isReceiptScope(receipt.authorized_scope)) {
    return err({ code: 'RECEIPT_STRUCTURE_INVALID', reason: 'authorized_scope is not a known receipt scope' });
  }
  const sequence = parseIssuerSequence(receipt.issuer_sequence);
  if (!sequence.ok) {
    return sequence;
  }
  if (sequence.value < 0n) {
    return err({ code: 'RECEIPT_STRUCTURE_INVALID', reason: 'issuer_sequence must be non-negative' });
  }
  if (!isUtcInstant(receipt.observation_time)) {
    return err({ code: 'RECEIPT_STRUCTURE_INVALID', reason: 'observation_time must be a UTC instant' });
  }
  if (!isTimeQuality(receipt.time_quality)) {
    return err({ code: 'RECEIPT_STRUCTURE_INVALID', reason: 'time_quality is not recognized' });
  }
  if (!NON_EMPTY.test(receipt.retention_terms.policy_id)) {
    return err({ code: 'RECEIPT_STRUCTURE_INVALID', reason: 'retention_terms.policy_id is required' });
  }
  if (
    receipt.retention_terms.min_retention_until !== null &&
    !isUtcInstant(receipt.retention_terms.min_retention_until)
  ) {
    return err({
      code: 'RECEIPT_STRUCTURE_INVALID',
      reason: 'retention_terms.min_retention_until must be null or a UTC instant',
    });
  }
  const ref = receipt.result_or_evidence_reference;
  if (ref.kind === 'evidence_ref' && !NON_EMPTY.test(ref.ref)) {
    return err({ code: 'RECEIPT_STRUCTURE_INVALID', reason: 'evidence_ref.ref is required' });
  }
  if (ref.kind === 'outcome' && !NON_EMPTY.test(ref.outcome)) {
    return err({ code: 'RECEIPT_STRUCTURE_INVALID', reason: 'outcome outcome label is required' });
  }
  if (!NON_EMPTY.test(receipt.authentication.scheme)) {
    return err({ code: 'RECEIPT_STRUCTURE_INVALID', reason: 'authentication.scheme is required' });
  }
  if (!NON_EMPTY.test(receipt.authentication.public_key_id)) {
    return err({ code: 'RECEIPT_STRUCTURE_INVALID', reason: 'authentication.public_key_id is required' });
  }
  if (!NON_EMPTY.test(receipt.authentication.signature)) {
    return err({ code: 'RECEIPT_STRUCTURE_INVALID', reason: 'authentication.signature is required' });
  }
  return ok(receipt);
}

export function validateScopedReceiptAuthorization(
  receipt: ScopedReceipt,
  issuerKind: ReceiptIssuerKind,
): Result<ScopedReceipt, ScopedReceiptAuthorizationFailure> {
  if (!isReceiptIssuerKind(issuerKind)) {
    return err({
      code: 'RECEIPT_SCOPE_ISSUER_MISMATCH',
      scope: receipt.authorized_scope,
      issuer_kind: issuerKind,
    });
  }
  if (!isIssuerAuthorizedForScope(issuerKind, receipt.authorized_scope)) {
    return err({
      code: 'RECEIPT_SCOPE_ISSUER_MISMATCH',
      scope: receipt.authorized_scope,
      issuer_kind: issuerKind,
    });
  }
  return ok(receipt);
}

export function validateScopedReceipt(
  receipt: ScopedReceipt,
  issuerKind: ReceiptIssuerKind,
): Result<ScopedReceipt, ScopedReceiptStructureFailure | ScopedReceiptAuthorizationFailure> {
  const structure = validateScopedReceiptStructure(receipt);
  if (!structure.ok) {
    return structure;
  }
  return validateScopedReceiptAuthorization(structure.value, issuerKind);
}

function mergeFinancialOutcome(
  current: EstablishedFinancialOutcome | null,
  receipt: ScopedReceipt,
): EstablishedFinancialOutcome {
  if (!isFinancialReceiptScope(receipt.authorized_scope)) {
    throw new Error('mergeFinancialOutcome called for non-financial scope');
  }
  if (current === null) {
    return {
      scope: receipt.authorized_scope,
      receipt_id: receipt.receipt_id,
      observation_time: receipt.observation_time,
    };
  }
  const existingRank = financialScopeRank(current.scope) ?? 0;
  const incomingRank = financialScopeRank(receipt.authorized_scope) ?? 0;
  if (incomingRank >= existingRank) {
    return {
      scope: receipt.authorized_scope,
      receipt_id: receipt.receipt_id,
      observation_time: receipt.observation_time,
    };
  }
  return current;
}

function transportReceiptDowngradesFinancialOutcome(
  aggregate: ScopedReceiptAggregate,
  receipt: ScopedReceipt,
): boolean {
  if (aggregate.financial_outcome === null) {
    return false;
  }
  const ref = receipt.result_or_evidence_reference;
  if (ref.kind === 'outcome' && isDowngradeOutcome(ref.outcome)) {
    return true;
  }
  if (isFinancialReceiptScope(receipt.authorized_scope)) {
    const established = aggregate.financial_outcome.scope;
    const incomingRank = financialScopeRank(receipt.authorized_scope) ?? 0;
    const establishedRank = financialScopeRank(established) ?? 0;
    if (incomingRank < establishedRank) {
      return true;
    }
  }
  return false;
}

export function ingestScopedReceipt(
  aggregate: ScopedReceiptAggregate,
  receipt: ScopedReceipt,
  issuerKind: ReceiptIssuerKind,
): Result<ScopedReceiptAggregate, ScopedReceiptIngestFailure> {
  if (receipt.object_key !== aggregate.object_key) {
    return err({
      code: 'RECEIPT_STRUCTURE_INVALID',
      reason: 'receipt object_key does not match aggregate object_key',
    });
  }

  const validated = validateScopedReceipt(receipt, issuerKind);
  if (!validated.ok) {
    return validated;
  }

  if (aggregate.receipts_by_id.has(receipt.receipt_id)) {
    return err({ code: 'DUPLICATE_RECEIPT_ID', receipt_id: receipt.receipt_id });
  }

  if (
    issuerKind === 'TRANSPORT' &&
    transportReceiptDowngradesFinancialOutcome(aggregate, receipt)
  ) {
    return err({
      code: 'FINANCIAL_OUTCOME_DOWNGRADE',
      established_scope: aggregate.financial_outcome!.scope,
      receipt_id: receipt.receipt_id,
    });
  }

  const issuerKey = issuerScopeKey(receipt.issuer_identity, receipt.authorized_scope);
  const prior = aggregate.latest_by_issuer_scope.get(issuerKey);
  const incomingSeq = BigInt(receipt.issuer_sequence);
  if (prior !== undefined && incomingSeq < BigInt(prior.issuer_sequence)) {
    return err({
      code: 'STALE_ISSUER_SEQUENCE',
      issuer_identity: receipt.issuer_identity,
      scope: receipt.authorized_scope,
    });
  }

  const receiptsById = new Map(aggregate.receipts_by_id);
  receiptsById.set(receipt.receipt_id, receipt);

  const latestByIssuerScope = new Map(aggregate.latest_by_issuer_scope);
  if (prior === undefined || incomingSeq >= BigInt(prior.issuer_sequence)) {
    latestByIssuerScope.set(issuerKey, receipt);
  }

  let financialOutcome = aggregate.financial_outcome;
  if (isFinancialReceiptScope(receipt.authorized_scope)) {
    financialOutcome = mergeFinancialOutcome(financialOutcome, receipt);
  }

  return ok({
    object_key: aggregate.object_key,
    receipts_by_id: receiptsById,
    latest_by_issuer_scope: latestByIssuerScope,
    financial_outcome: financialOutcome,
  });
}

/** Validate receipts without requiring arrival order (structure + issuer authorization only). */
export function validateScopedReceiptsOutOfOrder(
  receipts: readonly ScopedReceipt[],
  issuerKindForReceipt: (receipt: ScopedReceipt) => ReceiptIssuerKind,
): Result<readonly ScopedReceipt[], ScopedReceiptStructureFailure | ScopedReceiptAuthorizationFailure> {
  const validated: ScopedReceipt[] = [];
  for (const receipt of receipts) {
    const result = validateScopedReceipt(receipt, issuerKindForReceipt(receipt));
    if (!result.ok) {
      return result;
    }
    validated.push(result.value);
  }
  return ok(validated);
}

export function observedFinancialScopeFromReceipts(
  receipts: readonly ScopedReceipt[],
): (typeof FINANCIAL_RECEIPT_SCOPES)[number] | null {
  return strongestFinancialScope(receipts.map((r) => r.authorized_scope));
}

export { asUtcInstant };