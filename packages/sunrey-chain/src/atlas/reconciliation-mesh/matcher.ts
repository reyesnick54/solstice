import { createHash } from 'node:crypto';

import type { InstitutionalReconciliationProfile } from './types.ts';
import type { FinancialReconciliationRecord, ReconciliationMatchResult } from './types.ts';
import type { ReconciliationClassification } from './taxonomy.ts';

function matchId(parts: readonly string[]): string {
  return createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 24);
}

function timingWithinWindow(
  left: FinancialReconciliationRecord,
  right: FinancialReconciliationRecord,
  windowMs: number,
): boolean {
  const delta = Math.abs(Date.parse(left.observedAt) - Date.parse(right.observedAt));
  return delta <= windowMs;
}

function nativeQuantitiesExact(left: FinancialReconciliationRecord, right: FinancialReconciliationRecord): boolean {
  if (left.nativeAtomicQuantity === null && right.nativeAtomicQuantity === null) {
    return true;
  }
  if (left.nativeAtomicQuantity === null || right.nativeAtomicQuantity === null) {
    return false;
  }
  return left.nativeAtomicQuantity === right.nativeAtomicQuantity;
}

function classifyAmountCurrency(
  left: FinancialReconciliationRecord,
  right: FinancialReconciliationRecord,
  profile: InstitutionalReconciliationProfile,
): ReconciliationClassification {
  if (left.currency !== right.currency) {
    return 'CURRENCY_MISMATCH';
  }
  if (left.nativeAtomicQuantity !== null || right.nativeAtomicQuantity !== null) {
    if (!nativeQuantitiesExact(left, right)) {
      return 'AMOUNT_MISMATCH';
    }
  }
  if (left.amountMinor !== right.amountMinor) {
    if (profile.amountToleranceMinor !== null) {
      const delta =
        left.amountMinor > right.amountMinor
          ? left.amountMinor - right.amountMinor
          : right.amountMinor - left.amountMinor;
      if (delta <= profile.amountToleranceMinor) {
        return 'MATCHED';
      }
    }
    return 'AMOUNT_MISMATCH';
  }
  return 'MATCHED';
}

function tryPair(
  left: FinancialReconciliationRecord,
  right: FinancialReconciliationRecord,
  profile: InstitutionalReconciliationProfile,
  criterion: string,
): ReconciliationMatchResult | null {
  let ok = false;
  const notes: string[] = [`match_criterion:${criterion}`];

  switch (criterion) {
    case 'EXACT_TRANSACTION_ID':
      ok = Boolean(left.transactionId && right.transactionId && left.transactionId === right.transactionId);
      break;
    case 'AUTHENTICATED_PROVIDER_REFERENCE':
      ok = Boolean(
        left.providerReference && right.providerReference && left.providerReference === right.providerReference,
      );
      break;
    case 'SETTLEMENT_INSTRUCTION_REFERENCE':
      ok = Boolean(
        left.settlementInstructionRef &&
          right.settlementInstructionRef &&
          left.settlementInstructionRef === right.settlementInstructionRef,
      );
      break;
    case 'CORRELATION_IDENTIFIER':
      ok = Boolean(left.correlationId && right.correlationId && left.correlationId === right.correlationId);
      break;
    case 'AMOUNT_AND_CURRENCY':
      ok =
        left.currency === right.currency &&
        left.amountMinor === right.amountMinor &&
        nativeQuantitiesExact(left, right);
      break;
    case 'TIMING_WINDOW':
      ok = timingWithinWindow(left, right, profile.settlementLagMs);
      break;
    case 'COUNTERPARTY_EVIDENCE':
      ok = Boolean(
        left.counterpartyEvidenceRef &&
          right.counterpartyEvidenceRef &&
          left.counterpartyEvidenceRef === right.counterpartyEvidenceRef,
      );
      break;
    default:
      ok = false;
  }

  if (!ok) {
    return null;
  }

  const amountClass =
    criterion === 'AMOUNT_AND_CURRENCY'
      ? 'MATCHED'
      : classifyAmountCurrency(left, right, profile);

  let classification: ReconciliationClassification = amountClass;
  if (left.finalityState && right.finalityState && left.finalityState !== right.finalityState) {
    classification = 'FINALITY_MISMATCH';
    notes.push(`finality:${left.finalityState}:${right.finalityState}`);
  }

  if (left.duplicateOfRecordId || right.duplicateOfRecordId) {
    classification = 'DUPLICATE_RECORD';
    notes.push('duplicate_record_detected');
  }

  if (classification === 'MATCHED' && !timingWithinWindow(left, right, profile.settlementLagMs)) {
    if (criterion !== 'TIMING_WINDOW') {
      classification = 'PENDING_EXPECTED_SETTLEMENT';
      notes.push('within_authoritative_match_outside_settlement_window');
    }
  }

  const exposureMinor =
    classification === 'AMOUNT_MISMATCH' || classification === 'CURRENCY_MISMATCH'
      ? (left.amountMinor > right.amountMinor ? left.amountMinor - right.amountMinor : right.amountMinor - left.amountMinor)
      : 0n;

  return Object.freeze({
    matchId: matchId([left.recordId, right.recordId, criterion, classification]),
    classification,
    confidence: 'DETERMINISTIC',
    leftRecordId: left.recordId,
    rightRecordId: right.recordId,
    exposureMinor,
    currency: left.currency,
    notes: Object.freeze(notes),
    permitsFinancialCorrection: false,
  });
}

function fuzzyInvestigationCandidate(
  left: FinancialReconciliationRecord,
  right: FinancialReconciliationRecord,
): ReconciliationMatchResult {
  return Object.freeze({
    matchId: matchId([left.recordId, right.recordId, 'fuzzy']),
    classification: 'MANUAL_REVIEW_REQUIRED',
    confidence: 'PROBABILISTIC',
    leftRecordId: left.recordId,
    rightRecordId: right.recordId,
    exposureMinor: left.amountMinor,
    currency: left.currency,
    notes: Object.freeze(['fuzzy_match_investigation_candidate', 'no_automatic_correction']),
    permitsFinancialCorrection: false,
  });
}

export type HierarchicalMatchOutcome = {
  readonly authoritative: readonly ReconciliationMatchResult[];
  readonly investigationCandidates: readonly ReconciliationMatchResult[];
  readonly unmatchedLeft: readonly FinancialReconciliationRecord[];
  readonly unmatchedRight: readonly FinancialReconciliationRecord[];
};

/**
 * Hierarchical matcher: exact-reference cases are deterministic.
 * Probabilistic candidates never authorize corrections.
 */
export function runHierarchicalMatching(
  profile: InstitutionalReconciliationProfile,
  leftRecords: readonly FinancialReconciliationRecord[],
  rightRecords: readonly FinancialReconciliationRecord[],
): HierarchicalMatchOutcome {
  const authoritative: ReconciliationMatchResult[] = [];
  const investigationCandidates: ReconciliationMatchResult[] = [];
  const usedLeft = new Set<string>();
  const usedRight = new Set<string>();

  const attemptMatch = (left: FinancialReconciliationRecord, right: FinancialReconciliationRecord): boolean => {
    for (const criterion of profile.matchingCriteria) {
      const result = tryPair(left, right, profile, criterion);
      if (!result) {
        continue;
      }
      if (result.classification === 'MATCHED' || result.confidence === 'DETERMINISTIC') {
        authoritative.push(result);
        usedLeft.add(left.recordId);
        usedRight.add(right.recordId);
        return true;
      }
    }
    return false;
  };

  for (const left of leftRecords) {
    if (usedLeft.has(left.recordId)) {
      continue;
    }
    for (const right of rightRecords) {
      if (usedRight.has(right.recordId)) {
        continue;
      }
      if (attemptMatch(left, right)) {
        break;
      }
    }
  }

  const remainingLeft = leftRecords.filter((r) => !usedLeft.has(r.recordId));
  const remainingRight = rightRecords.filter((r) => !usedRight.has(r.recordId));

  for (const left of remainingLeft) {
    const near = remainingRight.find(
      (right) =>
        !usedRight.has(right.recordId) &&
        left.currency === right.currency &&
        timingWithinWindow(left, right, profile.settlementLagMs * 2),
    );
    if (near) {
      investigationCandidates.push(fuzzyInvestigationCandidate(left, near));
      usedLeft.add(left.recordId);
      usedRight.add(near.recordId);
    }
  }

  const unmatchedLeft: FinancialReconciliationRecord[] = [];
  for (const left of leftRecords) {
    if (usedLeft.has(left.recordId)) {
      continue;
    }
    const pendingRight = rightRecords.some(
      (right) =>
        right.correlationId === left.correlationId &&
        right.correlationId !== null &&
        timingWithinWindow(left, right, profile.settlementLagMs),
    );
    if (pendingRight) {
      authoritative.push(
        Object.freeze({
          matchId: matchId([left.recordId, 'pending']),
          classification: 'PENDING_EXPECTED_SETTLEMENT',
          confidence: 'DETERMINISTIC',
          leftRecordId: left.recordId,
          rightRecordId: null,
          exposureMinor: left.amountMinor,
          currency: left.currency,
          notes: Object.freeze(['awaiting_external_settlement']),
          permitsFinancialCorrection: false,
        }),
      );
      usedLeft.add(left.recordId);
      continue;
    }
    if (left.correlationId && rightRecords.length === 0) {
      authoritative.push(
        Object.freeze({
          matchId: matchId([left.recordId, 'pending-statement']),
          classification: 'PENDING_EXPECTED_SETTLEMENT',
          confidence: 'DETERMINISTIC',
          leftRecordId: left.recordId,
          rightRecordId: null,
          exposureMinor: left.amountMinor,
          currency: left.currency,
          notes: Object.freeze(['delayed_bank_statement_expected']),
          permitsFinancialCorrection: false,
        }),
      );
      usedLeft.add(left.recordId);
      continue;
    }
    unmatchedLeft.push(left);
  }

  const unmatchedRight = rightRecords.filter((r) => !usedRight.has(r.recordId));

  for (const left of unmatchedLeft) {
    authoritative.push(
      Object.freeze({
        matchId: matchId([left.recordId, 'missing-external']),
        classification: 'MISSING_EXTERNAL_RECORD',
        confidence: 'DETERMINISTIC',
        leftRecordId: left.recordId,
        rightRecordId: null,
        exposureMinor: left.amountMinor,
        currency: left.currency,
        notes: Object.freeze(['no_matching_external_record']),
        permitsFinancialCorrection: false,
      }),
    );
  }

  for (const right of unmatchedRight) {
    const classification: ReconciliationClassification = right.duplicateOfRecordId
      ? 'DUPLICATE_RECORD'
      : 'MISSING_INTERNAL_RECORD';
    authoritative.push(
      Object.freeze({
        matchId: matchId([right.recordId, 'missing-internal']),
        classification,
        confidence: 'DETERMINISTIC',
        leftRecordId: null,
        rightRecordId: right.recordId,
        exposureMinor: right.amountMinor,
        currency: right.currency,
        notes: Object.freeze([
          classification === 'DUPLICATE_RECORD' ? 'duplicate_provider_notification' : 'no_matching_internal_record',
        ]),
        permitsFinancialCorrection: false,
      }),
    );
  }

  return Object.freeze({
    authoritative: Object.freeze(authoritative),
    investigationCandidates: Object.freeze(investigationCandidates),
    unmatchedLeft: Object.freeze(unmatchedLeft),
    unmatchedRight: Object.freeze(unmatchedRight),
  });
}