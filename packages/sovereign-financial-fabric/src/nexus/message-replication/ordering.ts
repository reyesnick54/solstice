export type MessageOrderingSemantics = {
  readonly transportArrivalOrder: 'PER_RELAY_FIFO';
  readonly senderLocalSequence: 'MONOTONIC_PER_SENDER';
  readonly conversationCausalOrder: 'BEST_EFFORT_WHEN_CONVERSATION_REF_PRESENT';
  readonly mlsMembershipEpochOrder: 'AUTHORITATIVE_WHEN_MLS_EPOCH_REF_PRESENT';
  readonly economicInstructionLifecycle: 'KERNEL_GATED_SEPARATE_FROM_TRANSPORT';
  readonly universalConsensusRequired: false;
};

export const NEXUS_ORDERING_SEMANTICS: MessageOrderingSemantics = Object.freeze({
  transportArrivalOrder: 'PER_RELAY_FIFO',
  senderLocalSequence: 'MONOTONIC_PER_SENDER',
  conversationCausalOrder: 'BEST_EFFORT_WHEN_CONVERSATION_REF_PRESENT',
  mlsMembershipEpochOrder: 'AUTHORITATIVE_WHEN_MLS_EPOCH_REF_PRESENT',
  economicInstructionLifecycle: 'KERNEL_GATED_SEPARATE_FROM_TRANSPORT',
  universalConsensusRequired: false,
});

export function compareSenderSequence(a: string, b: string): number {
  const ai = BigInt(a);
  const bi = BigInt(b);
  if (ai < bi) return -1;
  if (ai > bi) return 1;
  return 0;
}