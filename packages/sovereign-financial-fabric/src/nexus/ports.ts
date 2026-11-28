import type { ActionIntent } from '@solstice/permissions';
import type { Sff3CorrelationId } from '../correlation/index.ts';

/**
 * NEXUS — decentralized encrypted economic communications (types only).
 * Economic intent is not Execution Authority.
 */

export type NexusIdentityPort = {
  readonly correlationId: Sff3CorrelationId;
  verifyEconomicActor(input: {
    readonly actorRef: string;
    readonly purpose: string;
  }): Promise<NexusActorAttestation>;
};

export type NexusActorAttestation = {
  readonly actorRef: string;
  readonly authenticated: boolean;
  readonly jurisdictionRef?: string;
};

export type NexusEncryptedChannelPort = {
  readonly channelId: string;
  deliverEncryptedPayload(input: NexusEncryptedPayload): Promise<NexusDeliveryReceipt>;
};

export type NexusEncryptedPayload = {
  readonly correlationId: Sff3CorrelationId;
  readonly ciphertextRef: string;
  readonly contentType: 'ECONOMIC_INTENT' | 'NEGOTIATION_OFFER' | 'NEGOTIATION_COUNTER';
};

export type NexusDeliveryReceipt = {
  readonly messageRef: string;
  readonly deliveredAt: string;
};

export type NexusIntentWorkflowPort = {
  readonly correlationId: Sff3CorrelationId;
  /** Converts a governed economic message into a structural ActionIntent for Kernel submission. */
  materializeActionIntent(input: NexusEconomicIntentEnvelope): Promise<ActionIntent>;
};

export type NexusEconomicIntentEnvelope = {
  readonly intentRef: string;
  readonly originatorRef: string;
  readonly summary: string;
  readonly jurisdictionRef: string;
};

export type NexusFinancialAuthorizationPort = {
  readonly correlationId: Sff3CorrelationId;
  /** Returns only a submission handle — Authority is issued by the Kernel on ALLOW. */
  requestKernelAuthorization(intent: ActionIntent): Promise<{ submissionRef: string }>;
};