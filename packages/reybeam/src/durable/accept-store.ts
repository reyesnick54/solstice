import type { ScopedReceipt, ScopedReceiptAggregate } from '../receipt/scoped-receipt.ts';
import { emptyScopedReceiptAggregate } from '../receipt/scoped-receipt.ts';

import { computeAcceptPayloadDigest } from './digest.ts';
import {
  ACCEPT_PAYLOAD_MISMATCH,
  freezeAcceptRecord,
  type AcceptDraft,
  type AcceptOperationRecord,
  type AcceptPayloadConflict,
} from './accept-types.ts';

function cloneAggregate(aggregate: ScopedReceiptAggregate): ScopedReceiptAggregate {
  return {
    object_key: aggregate.object_key,
    receipts_by_id: new Map(aggregate.receipts_by_id),
    latest_by_issuer_scope: new Map(aggregate.latest_by_issuer_scope),
    financial_outcome:
      aggregate.financial_outcome === null ? null : { ...aggregate.financial_outcome },
  };
}

export type DurableAcceptStore = {
  stageAccept(draft: AcceptDraft): Promise<AcceptOperationRecord | AcceptPayloadConflict>;
  getAccept(acceptId: string): Promise<AcceptOperationRecord | undefined>;
  updateAccept(record: AcceptOperationRecord): Promise<AcceptOperationRecord>;
  listIncompleteAccepts(): Promise<readonly AcceptOperationRecord[]>;
  getObjectAggregate(objectKey: string): Promise<ScopedReceiptAggregate | undefined>;
  saveObjectAggregate(aggregate: ScopedReceiptAggregate): Promise<void>;
  receiptOwner(receiptId: string): Promise<string | undefined>;
  bindReceiptToAccept(receiptId: string, acceptId: string): Promise<'bound' | 'already_bound'>;
  objectApplyCount(objectKey: string): Promise<number>;
  incrementObjectApplyCount(objectKey: string, acceptId: string): Promise<number>;
  getStagedReceipt(acceptId: string): Promise<ScopedReceipt | undefined>;
};

export class InMemoryDurableAcceptStore implements DurableAcceptStore {
  private readonly accepts = new Map<string, AcceptOperationRecord>();
  private readonly aggregates = new Map<string, ScopedReceiptAggregate>();
  private readonly receiptIndex = new Map<string, string>();
  private readonly stagedReceipts = new Map<string, ScopedReceipt>();
  private readonly objectApplyCounts = new Map<string, number>();

  async stageAccept(draft: AcceptDraft): Promise<AcceptOperationRecord | AcceptPayloadConflict> {
    const payloadDigest = computeAcceptPayloadDigest(draft);
    const existing = this.accepts.get(draft.acceptId);
    if (existing) {
      if (existing.payloadDigest !== payloadDigest) {
        return Object.freeze({
          code: ACCEPT_PAYLOAD_MISMATCH,
          existing,
          requestedPayloadDigest: payloadDigest,
        });
      }
      return existing;
    }
    const record = freezeAcceptRecord({
      acceptId: draft.acceptId,
      objectKey: draft.objectKey,
      envelopeDigest: draft.envelopeDigest,
      receiptId: draft.receipt.receipt_id,
      payloadDigest,
      issuerKind: draft.issuerKind,
      state: 'STAGED',
      objectApplied: false,
      receiptRecorded: false,
      stagedAt: draft.stagedAt,
      lastUpdatedAt: draft.stagedAt,
      rollbackReason: null,
      revision: 1,
    });
    this.accepts.set(record.acceptId, record);
    this.stagedReceipts.set(record.acceptId, draft.receipt);
    return record;
  }

  async getAccept(acceptId: string): Promise<AcceptOperationRecord | undefined> {
    return this.accepts.get(acceptId);
  }

  async updateAccept(record: AcceptOperationRecord): Promise<AcceptOperationRecord> {
    const existing = this.accepts.get(record.acceptId);
    const next = freezeAcceptRecord({
      ...record,
      revision: (existing?.revision ?? record.revision) + (existing ? 1 : 0),
    });
    this.accepts.set(next.acceptId, next);
    return next;
  }

  async listIncompleteAccepts(): Promise<readonly AcceptOperationRecord[]> {
    return [...this.accepts.values()].filter((row) => row.state === 'STAGED' || row.state === 'APPLYING');
  }

  async getObjectAggregate(objectKey: string): Promise<ScopedReceiptAggregate | undefined> {
    const aggregate = this.aggregates.get(objectKey);
    return aggregate ? cloneAggregate(aggregate) : undefined;
  }

  async saveObjectAggregate(aggregate: ScopedReceiptAggregate): Promise<void> {
    this.aggregates.set(aggregate.object_key, cloneAggregate(aggregate));
  }

  async receiptOwner(receiptId: string): Promise<string | undefined> {
    return this.receiptIndex.get(receiptId);
  }

  async bindReceiptToAccept(
    receiptId: string,
    acceptId: string,
  ): Promise<'bound' | 'already_bound'> {
    const owner = this.receiptIndex.get(receiptId);
    if (owner === undefined) {
      this.receiptIndex.set(receiptId, acceptId);
      return 'bound';
    }
    if (owner === acceptId) {
      return 'already_bound';
    }
    throw new Error('RECEIPT_ALREADY_OWNED_BY_DIFFERENT_ACCEPT');
  }

  async objectApplyCount(objectKey: string): Promise<number> {
    return this.objectApplyCounts.get(objectKey) ?? 0;
  }

  async getStagedReceipt(acceptId: string): Promise<ScopedReceipt | undefined> {
    return this.stagedReceipts.get(acceptId);
  }

  async incrementObjectApplyCount(objectKey: string, _acceptId: string): Promise<number> {
    const existing = this.objectApplyCounts.get(objectKey) ?? 0;
    const next = existing + 1;
    this.objectApplyCounts.set(objectKey, next);
    return next;
  }

  /** Test helper: list all accepts in durable storage. */
  listAccepts(): readonly AcceptOperationRecord[] {
    return [...this.accepts.values()];
  }
}

export function isAcceptPayloadConflict(
  value: AcceptOperationRecord | AcceptPayloadConflict,
): value is AcceptPayloadConflict {
  return 'code' in value && value.code === ACCEPT_PAYLOAD_MISMATCH;
}

export async function ensureObjectAggregate(
  store: DurableAcceptStore,
  objectKey: string,
): Promise<ScopedReceiptAggregate> {
  const existing = await store.getObjectAggregate(objectKey);
  if (existing) {
    return existing;
  }
  const seeded = emptyScopedReceiptAggregate(objectKey);
  await store.saveObjectAggregate(seeded);
  return seeded;
}