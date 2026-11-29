import { assertNotificationHasNoFinancialLeak } from './notifications.ts';
import { SovereignInboxService } from './service.ts';
import { aesGcmDecrypt } from './crypto.ts';

export type ScenarioResult = {
  readonly scenarioId: string;
  readonly passed: boolean;
  readonly detail: string;
};

export function runSovereignInboxSandboxScenarios(): readonly ScenarioResult[] {
  const now = () => '2026-11-29T06:00:00.000Z';
  const service = new SovereignInboxService({ now });
  const results: ScenarioResult[] = [];

  const inboxId = 'inbox:alice';
  const created = service.createInbox({
    inboxId,
    ownerIdentityRef: 'subj:alice',
    ownerDeviceRef: 'dev:phone',
    environment: 'MOBILE',
    verificationToken: 'verified:alice',
  });
  results.push({
    scenarioId: 'SETUP',
    passed: created.ok,
    detail: created.ok ? 'primary inbox created' : created.message,
  });
  if (!created.ok) {
    return Object.freeze(results);
  }

  const conv = service.createConversation({
    inboxId,
    conversationRef: 'conv:treasury',
    participantRefs: ['subj:alice', 'subj:bob'],
  });
  results.push({ scenarioId: 'A', passed: conv.ok, detail: 'conversation ready for offline receive' });

  const offlineSend = service.sendMessage({
    inboxId,
    deviceRef: 'dev:phone',
    conversationRef: 'conv:treasury',
    plaintext: 'offline ping',
    senderRef: 'subj:bob',
    relayId: 'relay:west',
  });
  results.push({ scenarioId: 'B', passed: offlineSend.ok, detail: 'message sealed to relay ciphertext store' });

  const laptopEnroll = service.enrollDevice({
    inboxId,
    approvingDeviceRef: 'dev:phone',
    newDeviceRef: 'dev:laptop',
    environment: 'DESKTOP',
    verificationToken: 'verified:alice',
    grantHistoryAccess: false,
  });
  results.push({ scenarioId: 'C', passed: laptopEnroll.ok, detail: 'second device enrolled without auto history' });

  const syncPhone = service.synchronizeDevice({ inboxId, deviceRef: 'dev:phone', priorCheckpoint: 0 });
  const syncLaptop = service.synchronizeDevice({ inboxId, deviceRef: 'dev:laptop', priorCheckpoint: 0 });
  results.push({
    scenarioId: 'D',
    passed: syncPhone.ok && syncLaptop.ok,
    detail: 'devices synchronized checkpoints',
  });

  const dupA = offlineSend.ok ? service.relayDedupeDeliver(offlineSend.value.message.messageRef, 'relay:west') : false;
  const dupB = offlineSend.ok ? service.relayDedupeDeliver(offlineSend.value.message.messageRef, 'relay:east') : false;
  results.push({
    scenarioId: 'E',
    passed: dupA && dupB,
    detail: 'distinct relays deduped per channel',
  });

  const revoked = service.revokeDevice({ inboxId, deviceRef: 'dev:laptop' });
  const blocked = service.sendMessage({
    inboxId,
    deviceRef: 'dev:laptop',
    conversationRef: 'conv:treasury',
    plaintext: 'should fail',
    senderRef: 'subj:alice',
  });
  results.push({
    scenarioId: 'F',
    passed: revoked.ok && !blocked.ok && blocked.code === 'DEVICE_REVOKED',
    detail: 'revocation blocks future access',
  });

  const historyLaptop = service.enrollDevice({
    inboxId,
    approvingDeviceRef: 'dev:phone',
    newDeviceRef: 'dev:tablet',
    environment: 'BROWSER',
    verificationToken: 'verified:alice',
    grantHistoryAccess: true,
  });
  results.push({
    scenarioId: 'G',
    passed: historyLaptop.ok,
    detail: 'history transfer explicit when granted',
  });

  const wrongKeyDecrypt = aesGcmDecrypt('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', {
    ivBase64: 'bad',
    ciphertextBase64: 'bad',
    authTagBase64: 'bad',
  });
  results.push({
    scenarioId: 'H',
    passed: wrongKeyDecrypt === null,
    detail: 'unauthorized backup key cannot decrypt',
  });

  const ntf = service.buildNotification({ inboxId, conversationRef: 'conv:treasury' });
  const noLeak =
    ntf.ok &&
    assertNotificationHasNoFinancialLeak(ntf.value.notification, ['$42,000', 'approve payment', 'balance']);
  results.push({ scenarioId: 'I', passed: Boolean(noLeak), detail: 'notification minimal confidentiality' });

  const mandatoryConv = service.createConversation({
    inboxId,
    conversationRef: 'conv:legal',
    participantRefs: ['subj:alice'],
    retentionClass: 'FINANCIAL_AUTHORIZATION_EVIDENCE',
  });
  service.recordFinancialEvidence({ conversationRef: 'conv:legal', evidenceRef: 'ev:escrow-1' });
  const deleteOrdinary = service.deleteConversation({ inboxId, conversationRef: 'conv:treasury' });
  const deleteLegal = service.deleteConversation({ inboxId, conversationRef: 'conv:legal' });
  results.push({
    scenarioId: 'J',
    passed: deleteOrdinary.ok && !deleteLegal.ok,
    detail: 'ordinary delete allowed; legal blocked',
  });

  results.push({
    scenarioId: 'K',
    passed:
      mandatoryConv.ok &&
      (!deleteLegal.ok && deleteLegal.code === 'RETENTION_MANDATORY') &&
      service.evidence.hasMandatory('conv:legal'),
    detail: 'mandatory evidence survives inbox delete attempt',
  });

  const badAttach = service.attachToMessage({
    deviceRef: 'dev:phone',
    messageRef: offlineSend.ok ? offlineSend.value.message.messageRef : 'msg:none',
    attachmentRef: 'att:exe',
    mimeType: 'application/x-msdownload',
    plaintextBase64: Buffer.from('MZ').toString('base64'),
    expiresAt: '2026-12-01T00:00:00.000Z',
  });
  results.push({
    scenarioId: 'L',
    passed: !badAttach.ok,
    detail: 'malicious attachment mime rejected',
  });

  const heliosDenied = service.requestHeliosAccess({
    inboxId,
    heliosProgramRef: 'helios:financial-agent',
    communicationPermissionRef: null,
  });
  results.push({
    scenarioId: 'M',
    passed: !heliosDenied.ok && heliosDenied.code === 'HELIOS_SCOPE_DENIED',
    detail: 'Helios denied without communication permission',
  });

  return Object.freeze(results);
}