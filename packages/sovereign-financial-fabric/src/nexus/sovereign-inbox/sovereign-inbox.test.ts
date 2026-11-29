import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SFF3_NEXUS_SOVEREIGN_INBOX_CAPABILITY } from './capability.ts';
import { unpackCiphertext, aesGcmDecrypt } from './crypto.ts';
import { runSovereignInboxSandboxScenarios } from './demo.ts';
import { SovereignInboxService } from './service.ts';
import { RelayCiphertextStore } from './store.ts';

describe('NEXUS Sovereign Inbox (SFF3-037)', () => {
  it('declares simulation capability without financial authority', () => {
    assert.equal(SFF3_NEXUS_SOVEREIGN_INBOX_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(SFF3_NEXUS_SOVEREIGN_INBOX_CAPABILITY.mayStorePlaintextCentrally, false);
  });

  it('persists encrypted relay records without plaintext search index', () => {
    const relay = new RelayCiphertextStore();
    assert.equal(relay.searchIndexSize(), 0);
  });

  it('separates message opened state from financial instruction status', () => {
    const service = new SovereignInboxService();
    const created = service.createInbox({
      inboxId: 'inbox:test',
      ownerIdentityRef: 'subj:t',
      ownerDeviceRef: 'dev:1',
      environment: 'MOBILE',
      verificationToken: 'verified:t',
    });
    assert.equal(created.ok, true);
    service.createConversation({
      inboxId: 'inbox:test',
      conversationRef: 'conv:1',
      participantRefs: ['subj:t'],
    });
    const sent = service.sendMessage({
      inboxId: 'inbox:test',
      deviceRef: 'dev:1',
      conversationRef: 'conv:1',
      plaintext: 'pay request',
      senderRef: 'subj:t',
      financialIntent: true,
    });
    assert.equal(sent.ok, true);
    if (!sent.ok) return;
    assert.equal(sent.value.message.financialInstructionStatus, 'PROPOSED');
    const opened = service.markMessageOpened({ inboxId: 'inbox:test', messageRef: sent.value.message.messageRef });
    assert.equal(opened.ok, true);
    if (opened.ok) {
      assert.equal(opened.value.localStatus, 'OPENED');
    }
    const after = service.getInbox('inbox:test');
    assert.ok(after);
    const msg = [...sent.value.message.messageRef];
    assert.ok(msg);
    const stored = sent.value.message;
    assert.equal(stored.financialInstructionStatus, 'PROPOSED');
    assert.equal(stored.localStatus, 'DELIVERED');
  });

  it('rejects unauthorized device after revocation', () => {
    const service = new SovereignInboxService();
    service.createInbox({
      inboxId: 'inbox:rev',
      ownerIdentityRef: 'subj:r',
      ownerDeviceRef: 'dev:a',
      environment: 'MOBILE',
      verificationToken: 'verified:r',
    });
    service.createConversation({ inboxId: 'inbox:rev', conversationRef: 'conv:r', participantRefs: ['subj:r'] });
    service.revokeDevice({ inboxId: 'inbox:rev', deviceRef: 'dev:a' });
    const send = service.sendMessage({
      inboxId: 'inbox:rev',
      deviceRef: 'dev:a',
      conversationRef: 'conv:r',
      plaintext: 'nope',
      senderRef: 'subj:r',
    });
    assert.equal(send.ok, false);
    if (!send.ok) {
      assert.equal(send.code, 'DEVICE_REVOKED');
    }
  });

  it('runs sandbox scenarios A through M', () => {
    const results = runSovereignInboxSandboxScenarios();
    const byId = new Map(results.map((r) => [r.scenarioId, r]));
    for (const id of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M']) {
      const row = byId.get(id);
      assert.ok(row, `missing scenario ${id}`);
      assert.equal(row.passed, true, `${id}: ${row.detail}`);
    }
  });

  it('performs local search only on authorized endpoint ciphertext', () => {
    const service = new SovereignInboxService();
    service.createInbox({
      inboxId: 'inbox:search',
      ownerIdentityRef: 'subj:s',
      ownerDeviceRef: 'dev:s',
      environment: 'DESKTOP',
      verificationToken: 'verified:s',
    });
    service.createConversation({
      inboxId: 'inbox:search',
      conversationRef: 'conv:s',
      participantRefs: ['subj:s'],
    });
    service.sendMessage({
      inboxId: 'inbox:search',
      deviceRef: 'dev:s',
      conversationRef: 'conv:s',
      plaintext: 'findme keyword',
      senderRef: 'subj:s',
    });
    const hits = service.localSearch('dev:s', 'findme');
    assert.equal(hits.length, 1);
    assert.equal(service.relay.searchIndexSize(), 0);
  });
});