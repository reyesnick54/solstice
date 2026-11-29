import { randomBytes } from 'node:crypto';

import { asDeviceId, asSolsticeIdentityId, type DeviceId, type SolsticeIdentityId } from '@solstice/identity';
import { SecretValue } from '@solstice/security';

import {
  decryptAead,
  deriveMessageKey,
  encryptAead,
  generateMessagingKeyPair,
  messageAuthenticationMac,
  verifyMessageAuthenticationMac,
} from './crypto.ts';
import {
  applyCommit,
  asCommitId,
  asEpochId,
  asProposalId,
  createInitialGroupState,
  propose,
  signCommit,
  type NexusGroupState,
  type NexusProposal,
} from './group-state.ts';
import { authorizeHeliosPlaintextAccess, type HeliosProcessingGrant } from './helios-gate.ts';
import { validateKeyPackage, signKeyPackage, type NexusKeyPackage, type NexusKeyPackageDraft } from './key-package.ts';
import { refuseFinancialKeyForMessaging, messagingKeyPurposeIsolated } from './key-separation.ts';
import { NexusMessagingStateVault } from './persistence.ts';
import { NexusReplayGuard } from './privacy.ts';
import { NexusRelayFabric } from './relay-fabric.ts';
import { NEXUS_CIPHER_SUITE_ID } from './crypto.ts';
import { NEXUS_E2E_MESSAGING_CAPABILITY, NEXUS_MESSAGING_KEY_PURPOSE } from './capability.ts';
import type {
  ConversationKind,
  ConversationId,
  MessageId,
  NexusCommunicationIdentityRef,
  NexusDeviceCredentialRef,
  NexusMessagingResult,
  ParticipantRole,
} from './types.ts';

const PROTOCOL_VERSION = 'sunrey.nexus.messaging.simulation.v1';

export type NexusConversation = {
  readonly conversationId: ConversationId;
  readonly kind: ConversationKind;
  readonly group: NexusGroupState;
};

export class NexusMlsMessagingEngine {
  readonly #relay = new NexusRelayFabric();
  readonly #replay = new NexusReplayGuard();
  readonly #vault = new NexusMessagingStateVault();
  readonly #proposals = new Map<string, NexusProposal[]>();

  initializeConversation(input: {
    kind: ConversationKind;
    founderIdentity: NexusCommunicationIdentityRef;
    founderCredential: NexusDeviceCredentialRef;
    founderKeys: ReturnType<typeof generateMessagingKeyPair>;
    invitees: readonly { identity: NexusCommunicationIdentityRef; credential: NexusDeviceCredentialRef; keys: ReturnType<typeof generateMessagingKeyPair> }[];
    nowIso: string;
  }): NexusMessagingResult<{ conversation: NexusConversation; founderKeyPackage: NexusKeyPackage }> {
    if (!messagingKeyPurposeIsolated(NEXUS_MESSAGING_KEY_PURPOSE)) {
      return { outcome: 'REFUSE', code: 'UNSUPPORTED_PROTOCOL', reason: 'messaging purpose misconfigured' };
    }
  if (refuseFinancialKeyForMessaging('WALLET_SIGNING')) {
      /* expected isolation — messaging keys are separate keypairs */
    }
    const conversationId = asConversationId(`conv_${randomBytes(8).toString('hex')}`);
    const rootSecret = new SecretValue(randomBytes(32));
    const founderPackage = this.#buildKeyPackage(
      input.founderIdentity,
      input.founderCredential,
      input.founderKeys,
      input.nowIso,
      'kp_founder',
    );
    const validatedFounder = validateKeyPackage(founderPackage, input.nowIso);
    if (validatedFounder.outcome !== 'OK') {
      return validatedFounder;
    }
    const inviteePackages: NexusKeyPackage[] = [];
    for (const [index, invitee] of input.invitees.entries()) {
      const pkg = this.#buildKeyPackage(
        invitee.identity,
        invitee.credential,
        invitee.keys,
        input.nowIso,
        `kp_inv_${index}`,
      );
      const validated = validateKeyPackage(pkg, input.nowIso);
      if (validated.outcome !== 'OK') {
        return validated;
      }
      inviteePackages.push(validated.value);
    }
    const group = createInitialGroupState({
      conversationId,
      rootSecret,
      founder: validatedFounder.value,
      invitees: inviteePackages,
    });
    this.#proposals.set(conversationId, []);
    return {
      outcome: 'OK',
      value: {
        conversation: { conversationId, kind: input.kind, group },
        founderKeyPackage: validatedFounder.value,
      },
    };
  }

  sendApplicationMessage(input: {
    conversation: NexusConversation;
    senderIdentityId: SolsticeIdentityId;
    senderDeviceId: DeviceId;
    plaintext: Uint8Array;
    nowIso: string;
  }): NexusMessagingResult<{ messageId: MessageId; relayRef: string }> {
    const member = input.conversation.group.members.find(
      (m) => m.identityId === input.senderIdentityId && m.deviceId === input.senderDeviceId && !m.removed,
    );
    if (!member) {
      return { outcome: 'REFUSE', code: 'UNAUTHORIZED_PARTICIPANT', reason: 'sender not in group' };
    }
    const messageId = asMessageId(`msg_${randomBytes(8).toString('hex')}`);
    const msgKey = deriveMessageKey(input.conversation.group.epochSecret, messageId);
    const aad = new TextEncoder().encode(
      `${input.conversation.conversationId}:${input.conversation.group.epoch}:${messageId}`,
    );
    const encrypted = encryptAead(msgKey, input.plaintext, aad);
    const wire = new TextEncoder().encode(`${encrypted.ciphertext}:${encrypted.iv}`);
    const mac = messageAuthenticationMac(input.conversation.group.epochSecret, wire);
    const relay = this.#relay.deliver({
      messageRef: messageId,
      conversationRef: input.conversation.conversationId,
      epoch: input.conversation.group.epoch,
      ciphertext: encrypted.ciphertext,
      iv: encrypted.iv,
      mac,
      nowIso: input.nowIso,
    });
    if (relay.outcome !== 'OK') {
      return relay;
    }
    return { outcome: 'OK', value: { messageId, relayRef: relay.value.messageRef } };
  }

  receiveApplicationMessage(input: {
    conversation: NexusConversation;
    messageId: MessageId;
    recipientIdentityId: SolsticeIdentityId;
    recipientDeviceId: DeviceId;
    originalCiphertextLength: number;
  }): NexusMessagingResult<Uint8Array> {
    const member = input.conversation.group.members.find(
      (m) =>
        m.identityId === input.recipientIdentityId && m.deviceId === input.recipientDeviceId && !m.removed,
    );
    if (!member) {
      return { outcome: 'REFUSE', code: 'UNAUTHORIZED_PARTICIPANT', reason: 'recipient not in group' };
    }
    const stored = this.#relay.fetch(input.messageId);
    if (!stored) {
      return { outcome: 'REFUSE', code: 'DECRYPTION_FAILED', reason: 'message not found at relay' };
    }
    if (stored.epoch !== input.conversation.group.epoch) {
      return { outcome: 'REFUSE', code: 'STALE_EPOCH', reason: 'message epoch does not match group' };
    }
    if (!this.#replay.register(input.messageId, stored.epoch)) {
      return { outcome: 'REFUSE', code: 'REPLAY_DETECTED', reason: 'duplicate message delivery' };
    }
    const wire = new TextEncoder().encode(`${stored.ciphertext}:${stored.iv}`);
    if (!verifyMessageAuthenticationMac(input.conversation.group.epochSecret, wire, stored.mac)) {
      return { outcome: 'REFUSE', code: 'CIPHERTEXT_INTEGRITY', reason: 'message mac invalid' };
    }
    const msgKey = deriveMessageKey(input.conversation.group.epochSecret, input.messageId);
    const ciphertext = stored.ciphertext;
    const aad = new TextEncoder().encode(
      `${input.conversation.conversationId}:${input.conversation.group.epoch}:${input.messageId}`,
    );
    const decrypted = decryptAead(msgKey, ciphertext, stored.iv, aad);
    if (!decrypted.ok) {
      return { outcome: 'REFUSE', code: 'DECRYPTION_FAILED', reason: 'no plaintext fallback on decrypt failure' };
    }
    if (input.originalCiphertextLength > 0 && decrypted.plaintext.length === 0) {
      return { outcome: 'REFUSE', code: 'DECRYPTION_FAILED', reason: 'empty plaintext rejected' };
    }
    return { outcome: 'OK', value: new Uint8Array(decrypted.plaintext) };
  }

  membershipChange(input: {
    conversation: NexusConversation;
    proposal: Omit<NexusProposal, 'proposalId' | 'createdAt'>;
    authorPrivateKeyPem: string;
    authorPublicKeyPem: string;
    nowIso: string;
  }): NexusMessagingResult<NexusConversation> {
    const proposal: NexusProposal = {
      ...input.proposal,
      proposalId: asProposalId(`prop_${randomBytes(6).toString('hex')}`),
      createdAt: input.nowIso,
    };
    const authorIsMember = input.conversation.group.members.some(
      (m) => m.identityId === proposal.authorIdentityId && !m.removed,
    );
    const proposed = propose({ state: input.conversation.group, proposal, authorIsMember });
    if (proposed.outcome !== 'OK') {
      return proposed;
    }
    const list = this.#proposals.get(input.conversation.conversationId) ?? [];
    list.push(proposal);
    this.#proposals.set(input.conversation.conversationId, list);
    const commitDraft = {
      commitId: asCommitId(`cmt_${randomBytes(6).toString('hex')}`),
      parentEpoch: proposed.value.epoch,
      newEpoch: proposed.value.epoch + 1,
      epochId: asEpochId(`${input.conversation.conversationId}:epoch:${proposed.value.epoch + 1}`),
      appliedProposals: [proposal.proposalId],
      authorIdentityId: proposal.authorIdentityId,
      createdAt: input.nowIso,
    };
    const commit = signCommit(commitDraft, input.authorPrivateKeyPem);
    const applied = applyCommit({
      state: { ...proposed.value, pendingProposals: list },
      commit,
      authorPublicKeyPem: input.authorPublicKeyPem,
      knownProposals: list,
    });
    if (applied.outcome !== 'OK') {
      return applied;
    }
    return {
      outcome: 'OK',
      value: { ...input.conversation, group: applied.value },
    };
  }

  persistConversation(conversation: NexusConversation): NexusMessagingResult<string> {
    const sealed = this.#vault.sealState({
      conversationId: conversation.conversationId,
      epoch: conversation.group.epoch,
      rootSecret: conversation.group.rootSecret,
      pendingProposalIds: conversation.group.pendingProposals.map((p) => p.proposalId),
    });
    return { outcome: 'OK', value: JSON.stringify(sealed) };
  }

  heliosDecrypt(input: {
    conversation: NexusConversation;
    grant: HeliosProcessingGrant | null;
    agentRole: ParticipantRole;
    plaintext: Uint8Array;
    nowIso: string;
  }): NexusMessagingResult<Uint8Array> {
    const gate = authorizeHeliosPlaintextAccess({
      group: input.conversation.group,
      grant: input.grant,
      agentRole: input.agentRole,
      nowIso: input.nowIso,
    });
    if (gate.outcome !== 'OK') {
      return gate;
    }
    return { outcome: 'OK', value: input.plaintext };
  }

  relayDecryptAttempt(): NexusMessagingResult<never> {
    return this.#relay.attemptDecryptAtRelay();
  }

  capability() {
    return NEXUS_E2E_MESSAGING_CAPABILITY;
  }

  #buildKeyPackage(
    identity: NexusCommunicationIdentityRef,
    credential: NexusDeviceCredentialRef,
    keys: ReturnType<typeof generateMessagingKeyPair>,
    nowIso: string,
    packageId: string,
  ): NexusKeyPackage {
    const expiresAt = credential.expiresAt;
    const draft: NexusKeyPackageDraft = {
      packageId,
      protocolVersion: PROTOCOL_VERSION,
      cipherSuite: NEXUS_CIPHER_SUITE_ID,
      identityId: identity.identityId,
      deviceId: credential.deviceId,
      initKeyPem: keys.publicKeyPem,
      credential,
      expiresAt,
    };
    return signKeyPackage(draft, keys.privateKey);
  }
}

export function asConversationId(value: string): ConversationId {
  return value as ConversationId;
}

export function asMessageId(value: string): MessageId {
  return value as MessageId;
}

export function fixtureDeviceCredential(deviceId: string, identityId: string, expiresAt: string): NexusDeviceCredentialRef {
  return {
    deviceId: asDeviceId(deviceId),
    identityId: asSolsticeIdentityId(identityId),
    credentialStatus: 'ACTIVE',
    hardwareBacked: true,
    expiresAt,
  };
}

export function fixtureIdentity(identityId: string, role: ParticipantRole): NexusCommunicationIdentityRef {
  return {
    identityId: asSolsticeIdentityId(identityId),
    role,
  };
}