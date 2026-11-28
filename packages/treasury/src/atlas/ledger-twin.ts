import { createHash } from 'node:crypto';

import type { UtcInstant } from '../../../domain/src/time.ts';
import type { ReconciliationConclusion } from '../product/reconciliation-engine.ts';

/**
 * Cryptographic Ledger Twin — hash-chained binding of internal ledger facts
 * to institutionally attested provider financial state. Not a second ledger.
 */
export type LedgerTwinAnchor = {
  readonly ledgerSnapshotHash: string;
  readonly providerBalanceHash: string;
  readonly reconciliationConclusion: ReconciliationConclusion | 'PENDING';
  readonly sequenceNumber: bigint;
  readonly priorTwinHash: string;
  readonly observedAt: UtcInstant;
};

export type CryptographicLedgerTwinRecord = LedgerTwinAnchor & {
  readonly twinHash: string;
  readonly evidenceRef: string;
};

const GENESIS_TWIN_HASH = '0'.repeat(64);

export function hashLedgerSnapshot(input: {
  readonly accountRef: string;
  readonly currency: string;
  readonly ledgerBalanceMinor: bigint;
  readonly journalTipSeq: string;
}): string {
  const canonical = JSON.stringify({
    accountRef: input.accountRef,
    currency: input.currency,
    ledgerBalanceMinor: input.ledgerBalanceMinor.toString(),
    journalTipSeq: input.journalTipSeq,
  });
  return createHash('sha256').update(canonical).digest('hex');
}

export function hashProviderBalance(input: {
  readonly provider: string;
  readonly externalAccount: string;
  readonly currency: string;
  readonly reportedMinor: bigint;
  readonly availableMinor: bigint | null;
  readonly reportedAt: UtcInstant;
  readonly evidenceSource: string;
}): string {
  const canonical = JSON.stringify({
    provider: input.provider,
    externalAccount: input.externalAccount,
    currency: input.currency,
    reportedMinor: input.reportedMinor.toString(),
    availableMinor: input.availableMinor?.toString() ?? null,
    reportedAt: input.reportedAt,
    evidenceSource: input.evidenceSource,
  });
  return createHash('sha256').update(canonical).digest('hex');
}

export function sealLedgerTwinRecord(
  anchor: LedgerTwinAnchor,
  evidenceRef: string,
): CryptographicLedgerTwinRecord {
  const material = [
    anchor.ledgerSnapshotHash,
    anchor.providerBalanceHash,
    anchor.reconciliationConclusion,
    anchor.sequenceNumber.toString(),
    anchor.priorTwinHash,
    anchor.observedAt,
    evidenceRef,
  ].join('\n');
  const twinHash = createHash('sha256').update(material).digest('hex');
  return Object.freeze({ ...anchor, twinHash, evidenceRef });
}

export function verifySourceSequenceIntegrity(
  priorTwinHash: string,
  expectedPrior: string | null,
  sequenceNumber: bigint,
  expectedNextSequence: bigint,
): boolean {
  if (sequenceNumber !== expectedNextSequence) {
    return false;
  }
  if (sequenceNumber === 1n && expectedPrior === null) {
    return priorTwinHash === GENESIS_TWIN_HASH;
  }
  if (sequenceNumber === 0n) {
    return priorTwinHash === GENESIS_TWIN_HASH;
  }
  if (!expectedPrior) {
    return false;
  }
  return priorTwinHash === expectedPrior;
}