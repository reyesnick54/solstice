import type { UtcInstant } from '@solstice/domain';

/**
 * Shared economic transaction correlation model.
 * Traces intent → authorization → execution → settlement → reconciliation.
 */

export const SFF3_CORRELATION_SCHEMA = Object.freeze({
  schemaVersion: 'sunrey.sff3.economic-transaction-correlation.v1',
});

export type Sff3Subsystem = 'ATLAS' | 'PRISM' | 'NEXUS' | 'KERNEL' | 'HELIOS' | 'LEDGER' | 'CHAIN';

export type Sff3CorrelationId = string & { readonly __brand: 'Sff3CorrelationId' };

export function asSff3CorrelationId(value: string): Sff3CorrelationId {
  return value as Sff3CorrelationId;
}

export type Sff3EconomicTransactionCorrelation = {
  readonly correlationId: Sff3CorrelationId;
  readonly schemaVersion: typeof SFF3_CORRELATION_SCHEMA.schemaVersion;
  readonly createdAt: UtcInstant;
  readonly originSubsystem: Sff3Subsystem;
  /** Populated when NEXUS or an agent surfaces structured economic intent. */
  readonly economicIntentRef?: string;
  /** Kernel submission reference after intent conversion. */
  readonly actionIntentRef?: string;
  /** Present only after ALLOW and authority verification — reference id, not secret material. */
  readonly executionAuthorityRef?: string;
  /** Ledger journal id after authorized posting. */
  readonly ledgerJournalRef?: string;
  /** PRISM settlement instruction id. */
  readonly settlementInstructionRef?: string;
  /** External bank or rail confirmation reference (authoritative at the provider). */
  readonly externalSettlementRef?: string;
  /** Evidence vault entry binding the correlation timeline. */
  readonly evidenceVaultRef?: string;
  readonly childSegmentRefs: readonly string[];
};

export type Sff3CorrelationSegment = {
  readonly segmentId: string;
  readonly correlationId: Sff3CorrelationId;
  readonly subsystem: Sff3Subsystem;
  readonly lifecycleStage: string;
  readonly occurredAt: UtcInstant;
  readonly canonicalEventType?: string;
  readonly externalRef?: string;
};