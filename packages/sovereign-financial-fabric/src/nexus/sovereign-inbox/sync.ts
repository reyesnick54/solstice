import type { ConversationMembership, DeviceRef, EncryptedMessageBlob, SynchronizationCheckpoint } from './types.ts';

export type SyncDelta = {
  readonly newMessages: readonly EncryptedMessageBlob[];
  readonly deliveryUpdates: Readonly<Record<string, import('./taxonomy.ts').LocalMessageStatus>>;
  readonly membershipChanges: readonly ConversationMembership[];
  readonly checkpoint: SynchronizationCheckpoint;
};

export function mergeMembershipDeterministic(
  left: ConversationMembership,
  right: ConversationMembership,
): ConversationMembership {
  if (left.conversationRef !== right.conversationRef) {
    throw new Error('conversation ref mismatch');
  }
  const winner = left.epoch >= right.epoch ? left : right;
  const participantRefs = Object.freeze(
    [...new Set([...winner.participantRefs])].sort((a, b) => a.localeCompare(b)),
  );
  return Object.freeze({
    ...winner,
    participantRefs,
    mutedDeviceRefs: Object.freeze([...winner.mutedDeviceRefs]),
  });
}

export function dedupeMessagesByRef(messages: readonly EncryptedMessageBlob[]): readonly EncryptedMessageBlob[] {
  const seen = new Map<string, EncryptedMessageBlob>();
  for (const message of messages) {
    const existing = seen.get(message.messageRef);
    if (!existing) {
      seen.set(message.messageRef, message);
      continue;
    }
    const keep = message.sentAt >= existing.sentAt ? message : existing;
    seen.set(message.messageRef, keep);
  }
  return Object.freeze([...seen.values()]);
}

export function buildSyncDelta(input: {
  readonly deviceRef: DeviceRef;
  readonly priorCheckpoint: number;
  readonly conversationEpoch: number;
  readonly pendingMessages: readonly EncryptedMessageBlob[];
  readonly memberships: readonly ConversationMembership[];
  readonly now: string;
}): SyncDelta {
  const deduped = dedupeMessagesByRef(input.pendingMessages);
  return Object.freeze({
    newMessages: deduped,
    deliveryUpdates: Object.freeze({}),
    membershipChanges: Object.freeze(input.memberships.map((m) => Object.freeze({ ...m }))),
    checkpoint: Object.freeze({
      deviceRef: input.deviceRef,
      sequence: input.priorCheckpoint + 1,
      updatedAt: input.now,
      conversationEpoch: input.conversationEpoch,
    }),
  });
}