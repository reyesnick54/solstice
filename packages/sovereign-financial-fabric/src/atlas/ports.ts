import type { Money } from '@solstice/money';
import type { ActionIntent } from '@solstice/permissions';
import type { Sff3CorrelationId } from '../correlation/index.ts';

/**
 * ATLAS — institutional banking coordination ports (types only).
 * Wiring lives in services and canonical owners; this package does not execute.
 */

export type AtlasInstitutionalBankingProviderPort = {
  readonly providerId: string;
  readonly capabilityGate: 'SIMULATION';
  describeAccount(externalAccountRef: string): Promise<AtlasExternalAccountSnapshot>;
  submitDepositInstruction(
    input: AtlasDepositInstruction,
  ): Promise<AtlasProviderInstructionReceipt>;
  submitWithdrawalInstruction(
    input: AtlasWithdrawalInstruction,
  ): Promise<AtlasProviderInstructionReceipt>;
};

export type AtlasExternalAccountSnapshot = {
  readonly externalAccountRef: string;
  readonly currencyCode: string;
  readonly reportedBalanceMinor: Money;
  readonly asOf: string;
  readonly providerAuthoritative: true;
};

export type AtlasDepositInstruction = {
  readonly correlationId: Sff3CorrelationId;
  readonly externalAccountRef: string;
  readonly amount: Money;
  readonly idempotencyKey: string;
};

export type AtlasWithdrawalInstruction = AtlasDepositInstruction;

export type AtlasProviderInstructionReceipt = {
  readonly providerInstructionRef: string;
  readonly status: 'ACCEPTED' | 'REJECTED' | 'PENDING';
};

export type AtlasUniversalLedgerPort = {
  readonly correlationId: Sff3CorrelationId;
  /** Returns journal reference after authorized posting by the ledger owner. */
  readonly postAuthorizedJournal: (intent: ActionIntent) => Promise<{ journalRef: string }>;
};

export type AtlasHeliosInsightPort = {
  readonly correlationId: Sff3CorrelationId;
  evaluateInstitutionalPosition(input: {
    readonly accountRef: string;
    readonly horizon: string;
  }): Promise<AtlasHeliosInsight>;
};

export type AtlasHeliosInsight = {
  readonly insightId: string;
  readonly recommendationClass: 'LIQUIDITY' | 'RESERVE' | 'RECONCILIATION';
  readonly grantsExecutionAuthority: false;
};

export type AtlasEvidenceObservationPort = {
  readonly correlationId: Sff3CorrelationId;
  sealInstitutionalObservation(payload: Record<string, unknown>): Promise<{ evidenceRef: string }>;
};