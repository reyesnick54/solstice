import type { ReceiptIssuerKind } from '../receipt/scope.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';

/** Wave 1 durable accept lifecycle (local evidence only; no money movement). */
export const ACCEPT_STATES = ['STAGED', 'APPLYING', 'APPLIED', 'ROLLED_BACK'] as const;

export type AcceptState = (typeof ACCEPT_STATES)[number];

export const TERMINAL_ACCEPT_STATES = ['APPLIED', 'ROLLED_BACK'] as const;

export type TerminalAcceptState = (typeof TERMINAL_ACCEPT_STATES)[number];

export const ACCEPT_PAYLOAD_MISMATCH = 'ACCEPT_PAYLOAD_MISMATCH' as const;

export type AcceptCrashPoint =
  | 'BEFORE_STAGED_COMMIT'
  | 'AFTER_STAGED_COMMIT'
  | 'BEFORE_OBJECT_APPLY'
  | 'AFTER_OBJECT_APPLY_BEFORE_RECEIPT_RECORD'
  | 'AFTER_RECEIPT_RECORD_BEFORE_APPLIED_COMMIT'
  | 'AFTER_APPLIED_COMMIT';

export class SimulatedAcceptCrash extends Error {
  readonly point: AcceptCrashPoint;

  constructor(point: AcceptCrashPoint) {
    super(`SIMULATED_ACCEPT_CRASH:${point}`);
    this.name = 'SimulatedAcceptCrash';
    this.point = point;
  }
}

export type AcceptDraft = {
  readonly acceptId: string;
  readonly objectKey: string;
  readonly envelopeDigest: string;
  readonly receipt: ScopedReceipt;
  readonly issuerKind: ReceiptIssuerKind;
  readonly stagedAt: string;
};

export type AcceptOperationRecord = {
  readonly acceptId: string;
  readonly objectKey: string;
  readonly envelopeDigest: string;
  readonly receiptId: string;
  readonly payloadDigest: string;
  readonly issuerKind: ReceiptIssuerKind;
  readonly state: AcceptState;
  readonly objectApplied: boolean;
  readonly receiptRecorded: boolean;
  readonly stagedAt: string;
  readonly lastUpdatedAt: string;
  readonly rollbackReason: string | null;
  readonly revision: number;
};

export type AcceptPayloadConflict = {
  readonly code: typeof ACCEPT_PAYLOAD_MISMATCH;
  readonly existing: AcceptOperationRecord;
  readonly requestedPayloadDigest: string;
};

export type AcceptFailure =
  | AcceptPayloadConflict
  | { readonly code: 'ACCEPT_INGEST_FAILED'; readonly reason: string }
  | { readonly code: 'DUPLICATE_RECEIPT_ID'; readonly receiptId: string };

export type AcceptSuccess = {
  readonly ok: true;
  readonly record: AcceptOperationRecord;
  readonly replay: boolean;
};

export type AcceptOutcome = AcceptSuccess | { readonly ok: false; readonly failure: AcceptFailure };

export type RecoveryStats = {
  readonly resumed: number;
  readonly completed: number;
  readonly rolledBack: number;
  readonly alreadyTerminal: number;
};

export function isTerminalAcceptState(state: AcceptState): state is TerminalAcceptState {
  return (TERMINAL_ACCEPT_STATES as readonly string[]).includes(state);
}

export function freezeAcceptRecord(record: AcceptOperationRecord): AcceptOperationRecord {
  return Object.freeze({ ...record });
}