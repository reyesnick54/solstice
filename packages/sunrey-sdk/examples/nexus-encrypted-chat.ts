/**
 * NEXUS SDK example — encrypted direct message (simulation).
 * Run: npm run quickstart (or node from repo root with strip-types)
 */

import { TextDecoder, TextEncoder } from 'node:util';

import {
  NexusDeveloperClient,
  fixtureDeviceCredential,
  fixtureIdentity,
  generateMessagingKeyPair,
} from '../src/nexus-developer/index.ts';

const NOW = '2026-11-29T12:00:00.000Z';
const LATER = '2027-01-01T00:00:00.000Z';

const client = new NexusDeveloperClient();
const engine = client.messagingEngine();
const aliceKeys = generateMessagingKeyPair();
const bobKeys = generateMessagingKeyPair();

const initialized = engine.initializeConversation({
  kind: 'DIRECT',
  founderIdentity: fixtureIdentity('id_alice', 'HUMAN'),
  founderCredential: fixtureDeviceCredential('dev_alice', 'id_alice', LATER),
  founderKeys: aliceKeys,
  invitees: [
    {
      identity: fixtureIdentity('id_bob', 'HUMAN'),
      credential: fixtureDeviceCredential('dev_bob', 'id_bob', LATER),
      keys: bobKeys,
    },
  ],
  nowIso: NOW,
});

if (initialized.outcome !== 'OK') {
  throw new Error(initialized.reason);
}

const aliceCred = fixtureDeviceCredential('dev_alice', 'id_alice', LATER);
const bobCred = fixtureDeviceCredential('dev_bob', 'id_bob', LATER);

const sent = engine.sendApplicationMessage({
  conversation: initialized.value.conversation,
  senderIdentityId: aliceCred.identityId,
  senderDeviceId: aliceCred.deviceId,
  plaintext: new TextEncoder().encode('NEXUS RC encrypted hello'),
  nowIso: NOW,
});

if (sent.outcome !== 'OK') {
  throw new Error(sent.reason);
}

const received = engine.receiveApplicationMessage({
  conversation: initialized.value.conversation,
  messageId: sent.value.messageId,
  recipientIdentityId: bobCred.identityId,
  recipientDeviceId: bobCred.deviceId,
  originalCiphertextLength: 0,
});

console.log(
  JSON.stringify({
    protocol: client.effectiveProtocolVersion(),
    relayNodes: client.relaySandbox().mesh.list().length,
    plaintext: received.outcome === 'OK' ? new TextDecoder().decode(received.value) : null,
  }),
);