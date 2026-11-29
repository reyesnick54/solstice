import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { generateMessagingKeyPair } from '../packages/sovereign-financial-fabric/src/nexus/messaging/crypto.ts';
import {
  NexusMlsMessagingEngine,
  fixtureDeviceCredential,
  fixtureIdentity,
} from '../packages/sovereign-financial-fabric/src/nexus/messaging/engine.ts';
import { NEXUS_E2E_MESSAGING_CAPABILITY } from '../packages/sovereign-financial-fabric/src/nexus/messaging/capability.ts';

describe('SFF3-036 — NEXUS end-to-end encryption integration', () => {
  it('registers capability and completes a direct encrypted round-trip', () => {
    assert.equal(NEXUS_E2E_MESSAGING_CAPABILITY.reference, 'SFF3-036');
    assert.equal(NEXUS_E2E_MESSAGING_CAPABILITY.claimsRfc9420Interoperability, false);

    const engine = new NexusMlsMessagingEngine();
    const founderKeys = generateMessagingKeyPair();
    const peerKeys = generateMessagingKeyPair();
    const expiry = '2099-01-01T00:00:00.000Z';
    const initialized = engine.initializeConversation({
      kind: 'DIRECT',
      founderIdentity: fixtureIdentity('id_a', 'HUMAN'),
      founderCredential: fixtureDeviceCredential('dev_a', 'id_a', expiry),
      founderKeys,
      invitees: [
        {
          identity: fixtureIdentity('id_b', 'HUMAN'),
          credential: fixtureDeviceCredential('dev_b', 'id_b', expiry),
          keys: peerKeys,
        },
      ],
      nowIso: '2026-11-29T12:00:00.000Z',
    });
    assert.equal(initialized.outcome, 'OK');
    const body = new TextEncoder().encode('integration-round-trip');
    const sent = engine.sendApplicationMessage({
      conversation: initialized.value.conversation,
      senderIdentityId: fixtureIdentity('id_a', 'HUMAN').identityId,
      senderDeviceId: fixtureDeviceCredential('dev_a', 'id_a', expiry).deviceId,
      plaintext: body,
      nowIso: '2026-11-29T12:00:01.000Z',
    });
    assert.equal(sent.outcome, 'OK');
    const received = engine.receiveApplicationMessage({
      conversation: initialized.value.conversation,
      messageId: sent.value.messageId,
      recipientIdentityId: fixtureIdentity('id_b', 'HUMAN').identityId,
      recipientDeviceId: fixtureDeviceCredential('dev_b', 'id_b', expiry).deviceId,
      originalCiphertextLength: 0,
    });
    assert.equal(received.outcome, 'OK');
    assert.equal(new TextDecoder().decode(received.value), 'integration-round-trip');
  });
});