import { asSff3CorrelationId } from '../../correlation/index.ts';
import { sealAttachment, verifyAttachmentIntegrity } from './attachments.ts';
import { generateDeviceMessageKey } from './crypto.ts';
import { EncryptedLocalInboxStore } from './local-store.ts';
import { buildPrivacyPreservingNotification } from './notifications.ts';
import type {
  EconomicEvidenceRetentionPort,
  HeliosCommunicationPermissionPort,
  NexusIdentityVerificationPort,
  VaultStoragePermissionPort,
} from './ports.ts';
import { MandatoryEvidenceLedger, RelayCiphertextStore } from './store.ts';
import { buildSyncDelta, mergeMembershipDeterministic } from './sync.ts';
import {
  NEXUS_SOVEREIGN_INBOX_SCHEMA_VERSION,
  RETENTION_CLASS_MANDATORY,
  type ClientEnvironment,
  type LocalMessageStatus,
  type RetentionClass,
} from './taxonomy.ts';
import type {
  ConversationMembership,
  ConversationRef,
  DeviceRef,
  EncryptedMessageBlob,
  EncryptedMessageRef,
  InboxResult,
  SovereignInbox,
  SovereignInboxId,
} from './types.ts';
import { inboxErr, inboxOk } from './types.ts';

export type SovereignInboxServiceOptions = {
  readonly relay?: RelayCiphertextStore;
  readonly evidence?: MandatoryEvidenceLedger;
  readonly identity?: NexusIdentityVerificationPort;
  readonly vault?: VaultStoragePermissionPort;
  readonly helios?: HeliosCommunicationPermissionPort;
  readonly evidencePort?: EconomicEvidenceRetentionPort;
  readonly now?: () => string;
};

function defaultIdentityPort(): NexusIdentityVerificationPort {
  return {
    verifyOwner(input) {
      const verified = input.verificationToken.startsWith('verified:');
      return { verified, assurance: verified ? 'SIMULATED_KNOWN' : 'NONE' };
    },
  };
}

function defaultVaultPort(): VaultStoragePermissionPort {
  return {
    requestVaultBackupAccess(input) {
      if (!input.explicitUserAuthorized) {
        return { decision: 'DENIED', reason: 'explicit user authorization required' };
      }
      return { decision: 'ALLOWED', reason: 'simulated vault scope granted' };
    },
  };
}

function defaultHeliosPort(): HeliosCommunicationPermissionPort {
  return {
    requestInboxProcessingAccess(input) {
      if (!input.communicationPermissionRef) {
        return { decision: 'DENIED', reason: 'no approved communication permission' };
      }
      return { decision: 'ALLOWED', reason: 'scoped communication permission' };
    },
  };
}

export class SovereignInboxService {
  readonly #relay: RelayCiphertextStore;
  readonly #evidence: MandatoryEvidenceLedger;
  readonly #identity: NexusIdentityVerificationPort;
  readonly #vault: VaultStoragePermissionPort;
  readonly #helios: HeliosCommunicationPermissionPort;
  readonly #now: () => string;
  readonly #inboxes = new Map<SovereignInboxId, SovereignInbox>();
  readonly #conversations = new Map<ConversationRef, ConversationMembership>();
  readonly #deviceKeys = new Map<DeviceRef, string>();
  readonly #localByDevice = new Map<DeviceRef, EncryptedLocalInboxStore>();
  readonly #messages = new Map<EncryptedMessageRef, EncryptedMessageBlob>();

  constructor(options: SovereignInboxServiceOptions = {}) {
    this.#relay = options.relay ?? new RelayCiphertextStore();
    this.#evidence = options.evidence ?? new MandatoryEvidenceLedger();
    this.#identity = options.identity ?? defaultIdentityPort();
    this.#vault = options.vault ?? defaultVaultPort();
    this.#helios = options.helios ?? defaultHeliosPort();
    this.#now = options.now ?? (() => new Date().toISOString());
  }

  get relay(): RelayCiphertextStore {
    return this.#relay;
  }

  get evidence(): MandatoryEvidenceLedger {
    return this.#evidence;
  }

  createInbox(input: {
    readonly inboxId: SovereignInboxId;
    readonly ownerIdentityRef: string;
    readonly ownerDeviceRef: DeviceRef;
    readonly environment: ClientEnvironment;
    readonly verificationToken: string;
  }): InboxResult<{ readonly inbox: SovereignInbox; readonly deviceKeyBase64: string }> {
    const verified = this.#identity.verifyOwner({
      ownerIdentityRef: input.ownerIdentityRef,
      verificationToken: input.verificationToken,
    });
    if (!verified.verified) {
      return inboxErr('VALIDATION_FAILED', 'owner identity verification failed');
    }
    const key = generateDeviceMessageKey();
    this.#deviceKeys.set(input.ownerDeviceRef, key.keyBase64);
    const local = new EncryptedLocalInboxStore(input.ownerDeviceRef, key.keyBase64);
    this.#localByDevice.set(input.ownerDeviceRef, local);

    const inbox: SovereignInbox = Object.freeze({
      schemaVersion: NEXUS_SOVEREIGN_INBOX_SCHEMA_VERSION,
      inboxId: input.inboxId,
      ownerIdentityRef: input.ownerIdentityRef,
      authorizedDevices: Object.freeze([
        Object.freeze({
          deviceRef: input.ownerDeviceRef,
          publicKeyFingerprint: key.fingerprint,
          environment: input.environment,
          enrolledAt: this.#now(),
          authorizationState: 'AUTHORIZED' as const,
          historyTransferAuthorized: true,
          syncCheckpoint: 0,
        }),
      ]),
      conversationRefs: Object.freeze([]),
      encryptedMessageRefs: Object.freeze([]),
      deliveryStateByMessage: Object.freeze({}),
      retentionPolicy: Object.freeze({
        retentionClass: 'ORDINARY_PRIVATE' as RetentionClass,
        retainUntil: null,
        userDays: null,
      }),
      syncCheckpoints: Object.freeze([]),
      revokedDeviceRefs: Object.freeze([]),
      backup: Object.freeze({
        mode: 'USER_MANAGED_ENCRYPTED' as const,
        vaultResourceRef: null,
        recoveryKeyFingerprint: null,
        explicitUserAuthorized: false,
      }),
    });
    this.#inboxes.set(input.inboxId, inbox);
    local.load({
      inbox,
      messages: [],
      conversations: [],
    });
    return inboxOk({ inbox, deviceKeyBase64: key.keyBase64 });
  }

  enrollDevice(input: {
    readonly inboxId: SovereignInboxId;
    readonly approvingDeviceRef: DeviceRef;
    readonly newDeviceRef: DeviceRef;
    readonly environment: ClientEnvironment;
    readonly verificationToken: string;
    readonly grantHistoryAccess: boolean;
  }): InboxResult<{ readonly inbox: SovereignInbox }> {
    const inbox = this.#inboxes.get(input.inboxId);
    if (!inbox) {
      return inboxErr('VALIDATION_FAILED', 'inbox not found');
    }
    if (inbox.revokedDeviceRefs.includes(input.approvingDeviceRef)) {
      return inboxErr('DEVICE_REVOKED', 'approving device is revoked');
    }
    const approver = inbox.authorizedDevices.find((d) => d.deviceRef === input.approvingDeviceRef);
    if (!approver || approver.authorizationState !== 'AUTHORIZED') {
      return inboxErr('DEVICE_NOT_AUTHORIZED', 'approving device not authorized');
    }
    const verified = this.#identity.verifyOwner({
      ownerIdentityRef: inbox.ownerIdentityRef,
      verificationToken: input.verificationToken,
    });
    if (!verified.verified) {
      return inboxErr('ENROLLMENT_PENDING', 'identity verification required for enrollment');
    }

    const key = generateDeviceMessageKey();
    this.#deviceKeys.set(input.newDeviceRef, key.keyBase64);
    const local = new EncryptedLocalInboxStore(input.newDeviceRef, key.keyBase64);
    this.#localByDevice.set(input.newDeviceRef, local);

    const pendingDevice = Object.freeze({
      deviceRef: input.newDeviceRef,
      publicKeyFingerprint: key.fingerprint,
      environment: input.environment,
      enrolledAt: this.#now(),
      authorizationState: 'AUTHORIZED' as const,
      historyTransferAuthorized: input.grantHistoryAccess,
      syncCheckpoint: 0,
    });

    const updated: SovereignInbox = Object.freeze({
      ...inbox,
      authorizedDevices: Object.freeze([...inbox.authorizedDevices, pendingDevice]),
    });
    this.#inboxes.set(input.inboxId, updated);

    const messages = input.grantHistoryAccess
      ? [...this.#messages.values()].filter((m) => updated.encryptedMessageRefs.includes(m.messageRef))
      : [];
    local.load({
      inbox: updated,
      messages,
      conversations: [...this.#conversations.values()],
    });

    return inboxOk({ inbox: updated });
  }

  createConversation(input: {
    readonly inboxId: SovereignInboxId;
    readonly conversationRef: ConversationRef;
    readonly participantRefs: readonly string[];
    readonly retentionClass?: RetentionClass;
  }): InboxResult<{ readonly conversation: ConversationMembership }> {
    const inbox = this.#inboxes.get(input.inboxId);
    if (!inbox) {
      return inboxErr('VALIDATION_FAILED', 'inbox not found');
    }
    const conversation: ConversationMembership = Object.freeze({
      conversationRef: input.conversationRef,
      participantRefs: Object.freeze([...input.participantRefs].sort()),
      epoch: 1,
      archived: false,
      mutedDeviceRefs: Object.freeze([]),
      retentionClass: input.retentionClass ?? 'ORDINARY_PRIVATE',
    });
    this.#conversations.set(input.conversationRef, conversation);
    const updated: SovereignInbox = Object.freeze({
      ...inbox,
      conversationRefs: Object.freeze([...inbox.conversationRefs, input.conversationRef]),
    });
    this.#inboxes.set(input.inboxId, updated);
    return inboxOk({ conversation });
  }

  sendMessage(input: {
    readonly inboxId: SovereignInboxId;
    readonly deviceRef: DeviceRef;
    readonly conversationRef: ConversationRef;
    readonly plaintext: string;
    readonly senderRef: string;
    readonly financialIntent?: boolean;
    readonly retentionClass?: RetentionClass;
    readonly relayId?: string;
  }): InboxResult<{ readonly message: EncryptedMessageBlob }> {
    const inbox = this.#inboxes.get(input.inboxId);
    if (!inbox) {
      return inboxErr('VALIDATION_FAILED', 'inbox not found');
    }
    if (inbox.revokedDeviceRefs.includes(input.deviceRef)) {
      return inboxErr('DEVICE_REVOKED', 'device revoked');
    }
    const device = inbox.authorizedDevices.find((d) => d.deviceRef === input.deviceRef);
    if (!device || device.authorizationState !== 'AUTHORIZED') {
      return inboxErr('DEVICE_NOT_AUTHORIZED', 'device not authorized');
    }
    const local = this.#localByDevice.get(input.deviceRef);
    const key = this.#deviceKeys.get(input.deviceRef);
    if (!local || !key) {
      return inboxErr('VALIDATION_FAILED', 'local store missing');
    }

    const messageRef = `msg:${input.inboxId}:${this.#messages.size + 1}`;
    const correlationId = asSff3CorrelationId(`sff3:nexus:${input.inboxId}:msg:${this.#messages.size + 1}`);
    const message = local.encryptOutboundPlaintext(input.plaintext, {
      messageRef,
      conversationRef: input.conversationRef,
      correlationId,
      senderRef: input.senderRef,
      sentAt: this.#now(),
      relayId: input.relayId ?? null,
      localStatus: 'DELIVERED',
      financialInstructionStatus: input.financialIntent ? 'PROPOSED' : 'NOT_APPLICABLE',
      retentionClass: input.retentionClass ?? 'ORDINARY_PRIVATE',
      attachmentRefs: Object.freeze([]),
    });

    this.#messages.set(messageRef, message);
    this.#relay.putMessage({
      messageRef,
      inboxId: input.inboxId,
      conversationRef: input.conversationRef,
      ciphertextBase64: message.ciphertextBase64,
      contentAuthTagBase64: message.contentAuthTagBase64,
      senderFingerprint: device.publicKeyFingerprint,
      sizeBytes: Buffer.from(message.ciphertextBase64, 'base64').length,
      deliveredToRelayAt: this.#now(),
      expiresAt: null,
      hasFinancialIntentSlot: Boolean(input.financialIntent),
    });

    const deliveryState: Record<string, LocalMessageStatus> = {
      ...inbox.deliveryStateByMessage,
      [messageRef]: 'DELIVERED',
    };
    const updated: SovereignInbox = Object.freeze({
      ...inbox,
      encryptedMessageRefs: Object.freeze([...inbox.encryptedMessageRefs, messageRef]),
      deliveryStateByMessage: Object.freeze(deliveryState),
    });
    this.#inboxes.set(input.inboxId, updated);
    const snap = local.snapshot();
    if (snap) {
      local.load({
        ...snap,
        inbox: updated,
        messages: Object.freeze([...snap.messages, message]),
      });
    }
    return inboxOk({ message });
  }

  receiveOfflineBatch(input: {
    readonly inboxId: SovereignInboxId;
    readonly deviceRef: DeviceRef;
  }): InboxResult<{ readonly messages: readonly EncryptedMessageBlob[] }> {
    const inbox = this.#inboxes.get(input.inboxId);
    if (!inbox) {
      return inboxErr('VALIDATION_FAILED', 'inbox not found');
    }
    const pending = this.#relay.listPendingForInbox(input.inboxId);
    const local = this.#localByDevice.get(input.deviceRef);
  const key = this.#deviceKeys.get(input.deviceRef);
    if (!local || !key) {
      return inboxErr('DEVICE_NOT_AUTHORIZED', 'device local store missing');
    }
    const messages: EncryptedMessageBlob[] = [];
    for (const row of pending) {
      const blob = this.#messages.get(row.messageRef);
      if (blob) {
        messages.push(blob);
      }
    }
    const snap = local.snapshot();
    if (snap) {
      local.load({
        ...snap,
        messages: Object.freeze([...snap.messages, ...messages]),
      });
    }
    return inboxOk({ messages: Object.freeze(messages) });
  }

  synchronizeDevice(input: {
    readonly inboxId: SovereignInboxId;
    readonly deviceRef: DeviceRef;
    readonly priorCheckpoint: number;
  }): InboxResult<{ readonly delta: ReturnType<typeof buildSyncDelta> }> {
    const inbox = this.#inboxes.get(input.inboxId);
    if (!inbox) {
      return inboxErr('VALIDATION_FAILED', 'inbox not found');
    }
    if (inbox.revokedDeviceRefs.includes(input.deviceRef)) {
      return inboxErr('DEVICE_REVOKED', 'device revoked');
    }
    const device = inbox.authorizedDevices.find((d) => d.deviceRef === input.deviceRef);
    if (!device || device.authorizationState !== 'AUTHORIZED') {
      return inboxErr('DEVICE_NOT_AUTHORIZED', 'device not authorized');
    }
    const memberships = inbox.conversationRefs
      .map((ref) => this.#conversations.get(ref))
      .filter((c): c is ConversationMembership => Boolean(c));
    const epoch = memberships.reduce((max, m) => Math.max(max, m.epoch), 0);
    const pending = [...this.#messages.values()].filter((m) => inbox.encryptedMessageRefs.includes(m.messageRef));
    const delta = buildSyncDelta({
      deviceRef: input.deviceRef,
      priorCheckpoint: input.priorCheckpoint,
      conversationEpoch: epoch,
      pendingMessages: pending,
      memberships,
      now: this.#now(),
    });
    const checkpoints = Object.freeze([
      ...inbox.syncCheckpoints.filter((c) => c.deviceRef !== input.deviceRef),
      delta.checkpoint,
    ]);
    const devices = inbox.authorizedDevices.map((d) =>
      d.deviceRef === input.deviceRef ? Object.freeze({ ...d, syncCheckpoint: delta.checkpoint.sequence }) : d,
    );
    const updated: SovereignInbox = Object.freeze({
      ...inbox,
      syncCheckpoints: checkpoints,
      authorizedDevices: Object.freeze(devices),
    });
    this.#inboxes.set(input.inboxId, updated);
    const local = this.#localByDevice.get(input.deviceRef);
    const snap = local?.snapshot();
    if (local && snap) {
      local.load({ ...snap, inbox: updated, messages: delta.newMessages, conversations: delta.membershipChanges });
    }
    return inboxOk({ delta });
  }

  markMessageOpened(input: {
    readonly inboxId: SovereignInboxId;
    readonly messageRef: EncryptedMessageRef;
  }): InboxResult<{ readonly localStatus: LocalMessageStatus }> {
    const inbox = this.#inboxes.get(input.inboxId);
    if (!inbox) {
      return inboxErr('VALIDATION_FAILED', 'inbox not found');
    }
    const message = this.#messages.get(input.messageRef);
    if (!message) {
      return inboxErr('VALIDATION_FAILED', 'message not found');
    }
    const updatedMessage = Object.freeze({ ...message, localStatus: 'OPENED' as const });
    this.#messages.set(input.messageRef, updatedMessage);
    const deliveryState = Object.freeze({ ...inbox.deliveryStateByMessage, [input.messageRef]: 'OPENED' as const });
    this.#inboxes.set(
      input.inboxId,
      Object.freeze({ ...inbox, deliveryStateByMessage: deliveryState }),
    );
    return inboxOk({ localStatus: 'OPENED' });
  }

  revokeDevice(input: {
    readonly inboxId: SovereignInboxId;
    readonly deviceRef: DeviceRef;
  }): InboxResult<{ readonly inbox: SovereignInbox }> {
    const inbox = this.#inboxes.get(input.inboxId);
    if (!inbox) {
      return inboxErr('VALIDATION_FAILED', 'inbox not found');
    }
    const devices = inbox.authorizedDevices.map((d) =>
      d.deviceRef === input.deviceRef
        ? Object.freeze({ ...d, authorizationState: 'REVOKED' as const })
        : d,
    );
    const updated: SovereignInbox = Object.freeze({
      ...inbox,
      authorizedDevices: Object.freeze(devices),
      revokedDeviceRefs: Object.freeze([...inbox.revokedDeviceRefs, input.deviceRef]),
    });
    this.#inboxes.set(input.inboxId, updated);
    this.#deviceKeys.delete(input.deviceRef);
    return inboxOk({ inbox: updated });
  }

  configureBackup(input: {
    readonly inboxId: SovereignInboxId;
    readonly vaultResourceRef: string;
    readonly explicitUserAuthorized: boolean;
  }): InboxResult<{ readonly inbox: SovereignInbox }> {
    const inbox = this.#inboxes.get(input.inboxId);
    if (!inbox) {
      return inboxErr('VALIDATION_FAILED', 'inbox not found');
    }
    const vaultDecision = this.#vault.requestVaultBackupAccess({
      ownerIdentityRef: inbox.ownerIdentityRef,
      resourceRef: input.vaultResourceRef,
      purposeRef: 'NEXUS_INBOX_BACKUP',
      explicitUserAuthorized: input.explicitUserAuthorized,
    });
    if (vaultDecision.decision === 'DENIED') {
      return inboxErr('VAULT_PERMISSION_DENIED', vaultDecision.reason);
    }
    const updated: SovereignInbox = Object.freeze({
      ...inbox,
      backup: Object.freeze({
        ...inbox.backup,
        vaultResourceRef: input.vaultResourceRef,
        explicitUserAuthorized: input.explicitUserAuthorized,
      }),
    });
    this.#inboxes.set(input.inboxId, updated);
    return inboxOk({ inbox: updated });
  }

  requestHeliosAccess(input: {
    readonly inboxId: SovereignInboxId;
    readonly heliosProgramRef: string;
    readonly communicationPermissionRef: string | null;
  }): InboxResult<{ readonly decision: string }> {
    const inbox = this.#inboxes.get(input.inboxId);
    if (!inbox) {
      return inboxErr('VALIDATION_FAILED', 'inbox not found');
    }
    const decision = this.#helios.requestInboxProcessingAccess({
      heliosProgramRef: input.heliosProgramRef,
      ownerIdentityRef: inbox.ownerIdentityRef,
      communicationPermissionRef: input.communicationPermissionRef,
    });
    if (decision.decision === 'DENIED') {
      return inboxErr('HELIOS_SCOPE_DENIED', decision.reason);
    }
    return inboxOk({ decision: decision.decision });
  }

  deleteConversation(input: {
    readonly inboxId: SovereignInboxId;
    readonly conversationRef: ConversationRef;
  }): InboxResult<{ readonly deleted: boolean; readonly mandatoryEvidenceRetained: boolean }> {
    const inbox = this.#inboxes.get(input.inboxId);
    if (!inbox) {
      return inboxErr('VALIDATION_FAILED', 'inbox not found');
    }
    const conversation = this.#conversations.get(input.conversationRef);
    if (!conversation) {
      return inboxErr('VALIDATION_FAILED', 'conversation not found');
    }
    if (RETENTION_CLASS_MANDATORY.has(conversation.retentionClass) || this.#evidence.hasMandatory(input.conversationRef)) {
      return inboxErr('RETENTION_MANDATORY', 'mandatory financial evidence must remain');
    }
    this.#conversations.delete(input.conversationRef);
    const updated: SovereignInbox = Object.freeze({
      ...inbox,
      conversationRefs: Object.freeze(inbox.conversationRefs.filter((r) => r !== input.conversationRef)),
    });
    this.#inboxes.set(input.inboxId, updated);
    return inboxOk({ deleted: true, mandatoryEvidenceRetained: false });
  }

  recordFinancialEvidence(input: {
    readonly conversationRef: ConversationRef;
    readonly evidenceRef: string;
  }): void {
    this.#evidence.retain(input.conversationRef, [input.evidenceRef]);
  }

  buildNotification(input: {
    readonly inboxId: SovereignInboxId;
    readonly conversationRef: ConversationRef | null;
  }): InboxResult<{ readonly notification: import('./types.ts').PrivacyPreservingNotification }> {
    return inboxOk({
      notification: buildPrivacyPreservingNotification({
        notificationId: `ntf:${input.inboxId}:${this.#now()}`,
        inboxId: input.inboxId,
        conversationRef: input.conversationRef,
        now: this.#now(),
      }),
    });
  }

  relayDedupeDeliver(messageRef: EncryptedMessageRef, relayId: string): boolean {
    return this.#relay.markRelayDelivered(`${messageRef}:${relayId}`);
  }

  mergeConversationMembership(left: ConversationMembership, right: ConversationMembership): ConversationMembership {
    const merged = mergeMembershipDeterministic(left, right);
    this.#conversations.set(merged.conversationRef, merged);
    return merged;
  }

  localSearch(deviceRef: DeviceRef, query: string): readonly { readonly messageRef: EncryptedMessageRef; readonly conversationRef: ConversationRef }[] {
    return this.#localByDevice.get(deviceRef)?.searchLocal(query) ?? [];
  }

  attachToMessage(input: {
    readonly deviceRef: DeviceRef;
    readonly messageRef: EncryptedMessageRef;
    readonly attachmentRef: string;
    readonly mimeType: string;
    readonly plaintextBase64: string;
    readonly expiresAt: string;
  }): InboxResult<{ readonly attachment: import('./types.ts').EncryptedAttachmentRecord }> {
    const key = this.#deviceKeys.get(input.deviceRef);
    if (!key) {
      return inboxErr('DEVICE_NOT_AUTHORIZED', 'device key missing');
    }
    const sealed = sealAttachment({
      attachmentRef: input.attachmentRef,
      messageRef: input.messageRef,
      mimeType: input.mimeType,
      plaintextBase64: input.plaintextBase64,
      deviceKeyBase64: key,
      expiresAt: input.expiresAt,
    });
    if (!sealed.ok) {
      return sealed;
    }
    if (!verifyAttachmentIntegrity(sealed.value)) {
      return inboxErr('ATTACHMENT_REJECTED', 'integrity check failed');
    }
    this.#relay.putAttachment(sealed.value);
    return inboxOk({ attachment: sealed.value });
  }

  getInbox(inboxId: SovereignInboxId): SovereignInbox | null {
    return this.#inboxes.get(inboxId) ?? null;
  }
}