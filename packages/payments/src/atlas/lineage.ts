import { sha256Hex } from '../../../security/src/hash.ts';

import type { InstitutionalFinancialMessage } from './canonical-message.ts';
import type { Iso20022MessageFamily } from './iso20022/families.ts';
import type { Iso20022SchemaVersion } from './iso20022/versions.ts';

export type MessageLineageRecord = {
  readonly messageId: string;
  readonly institutionId: string;
  readonly isoFamily: Iso20022MessageFamily | null;
  readonly isoVersion: Iso20022SchemaVersion | null;
  readonly parentMessageId: string | null;
  readonly originalPayloadSha256: string;
  readonly canonicalSnapshotSha256: string;
  readonly evidenceRef: string | null;
  readonly ingestedAt: string;
};

export type LineageStore = {
  readonly has: (messageId: string) => boolean;
  readonly append: (record: MessageLineageRecord) => void;
  readonly get: (messageId: string) => MessageLineageRecord | null;
  readonly reconstructChain: (messageId: string) => readonly MessageLineageRecord[];
};

export class InMemoryMessageLineageStore implements LineageStore {
  private readonly byId = new Map<string, MessageLineageRecord>();

  has(messageId: string): boolean {
    return this.byId.has(messageId);
  }

  append(record: MessageLineageRecord): void {
    if (this.byId.has(record.messageId)) {
      throw new Error(`duplicate lineage record for ${record.messageId}`);
    }
    this.byId.set(record.messageId, Object.freeze({ ...record }));
  }

  get(messageId: string): MessageLineageRecord | null {
    return this.byId.get(messageId) ?? null;
  }

  reconstructChain(messageId: string): readonly MessageLineageRecord[] {
    const chain: MessageLineageRecord[] = [];
    let current: string | null = messageId;
    const seen = new Set<string>();
    while (current) {
      if (seen.has(current)) {
        break;
      }
      seen.add(current);
      const record = this.byId.get(current);
      if (!record) {
        break;
      }
      chain.push(record);
      current = record.parentMessageId;
    }
    return Object.freeze(chain);
  }
}

export function hashMessagePayload(payload: string): string {
  return sha256Hex(payload);
}

export function hashCanonicalSnapshot(message: InstitutionalFinancialMessage): string {
  return sha256Hex(
    JSON.stringify({
      messageId: message.messageId,
      institutionId: message.institutionId,
      instructionId: message.instructionId,
      endToEndId: message.endToEndId,
      amount: message.amount ? message.amount.minorUnits.toString() : null,
      currency: message.currency,
      settlementReferences: message.settlementReferences,
      schema: message.messageSchemaVersion,
    }),
  );
}

export function sealLineageRecord(input: {
  readonly message: InstitutionalFinancialMessage;
  readonly originalPayload: string;
  readonly evidenceRef: string | null;
  readonly ingestedAt: string;
}): MessageLineageRecord {
  return Object.freeze({
    messageId: input.message.messageId,
    institutionId: input.message.institutionId,
    isoFamily: input.message.isoFamily,
    isoVersion: input.message.isoVersion,
    parentMessageId: input.message.lineageParentMessageId,
    originalPayloadSha256: hashMessagePayload(input.originalPayload),
    canonicalSnapshotSha256: hashCanonicalSnapshot(input.message),
    evidenceRef: input.evidenceRef,
    ingestedAt: input.ingestedAt,
  });
}