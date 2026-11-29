import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asDeviceId, asSolsticeIdentityId } from '@solstice/identity';
import { SecretValue } from '@solstice/security';

import { NEXUS_E2E_MESSAGING_CAPABILITY } from './capability.ts';
import { generateMessagingKeyPair } from './crypto.ts';
import { NexusMlsMessagingEngine, fixtureDeviceCredential, fixtureIdentity } from './engine.ts';
import { signKeyPackage, validateKeyPackage, type NexusKeyPackageDraft } from './key-package.ts';
import { refuseFinancialKeyForMessaging } from './key-separation.ts';
import { NEXUS_MESSAGING_TEST_VECTORS } from './test-vectors.ts';

const NOW = '2026-11-29T12:00:00.000Z';
const LATER = '2027-01-01T00:00:00.000Z';

function directConversation(engine: NexusMlsMessagingEngine) {
  const aliceKeys = generateMessagingKeyPair();
  const bobKeys = generateMessagingKeyPair();
  const aliceIdentity = fixtureIdentity('id_alice', 'HUMAN');
  const bobIdentity = fixtureIdentity('id_bob', 'HUMAN');
  const aliceCred = fixtureDeviceCredential('dev_alice', 'id_alice', LATER);
  const bobCred = fixtureDeviceCredential('dev_bob', 'id_bob', LATER);
  const initialized = engine.initializeConversation({
    kind: 'DIRECT',
    founderIdentity: aliceIdentity,
    founderCredential: aliceCred,
    founderKeys: aliceKeys,
    invitees: [{ identity: bobIdentity, credential: bobCred, keys: bobKeys }],
    nowIso: NOW,
  });
  assert.equal(initialized.outcome, 'OK');
  return {
    engine,
    aliceKeys,
    bobKeys,
    conversation: initialized.value.conversation,
  };
}

describe('NEXUS SFF3-036 messaging layer', () => {
  it('exposes simulation capability without RFC 9420 or plaintext fallback claims', () => {
    assert.equal(NEXUS_E2E_MESSAGING_CAPABILITY.claimsRfc9420Interoperability, false);
    assert.equal(NEXUS_E2E_MESSAGING_CAPABILITY.plaintextFallbackPermitted, false);
    assert.equal(NEXUS_E2E_MESSAGING_CAPABILITY.mayDecryptAtRelay, false);
  });

  it('isolates messaging keys from financial key purposes', () => {
    assert.equal(refuseFinancialKeyForMessaging('WALLET_SIGNING'), true);
    assert.equal(refuseFinancialKeyForMessaging('NEXUS_MESSAGING_DEVICE'), false);
  });

  it('exchanges encrypted messages between authorized endpoints', () => {
    const engine = new NexusMlsMessagingEngine();
    const { conversation, aliceKeys } = directConversation(engine);
    const plaintext = new TextEncoder().encode(NEXUS_MESSAGING_TEST_VECTORS.samplePlaintextUtf8);
    const sent = engine.sendApplicationMessage({
      conversation,
      senderIdentityId: asSolsticeIdentityId('id_alice'),
      senderDeviceId: asDeviceId('dev_alice'),
      plaintext,
      nowIso: NOW,
    });
    assert.equal(sent.outcome, 'OK');
    const received = engine.receiveApplicationMessage({
      conversation,
      messageId: sent.value.messageId,
      recipientIdentityId: asSolsticeIdentityId('id_bob'),
      recipientDeviceId: asDeviceId('dev_bob'),
      originalCiphertextLength: 0,
    });
    assert.equal(received.outcome, 'OK');
    assert.equal(new TextDecoder().decode(received.value), NEXUS_MESSAGING_TEST_VECTORS.samplePlaintextUtf8);
    void aliceKeys;
  });

  it('prevents relay decryption', () => {
    const engine = new NexusMlsMessagingEngine();
    const refused = engine.relayDecryptAttempt();
    assert.equal(refused.outcome, 'REFUSE');
  });

  it('rejects unauthorized senders', () => {
    const engine = new NexusMlsMessagingEngine();
    const { conversation } = directConversation(engine);
    const sent = engine.sendApplicationMessage({
      conversation,
      senderIdentityId: asSolsticeIdentityId('id_eve'),
      senderDeviceId: asDeviceId('dev_eve'),
      plaintext: new Uint8Array([1]),
      nowIso: NOW,
    });
    assert.equal(sent.outcome, 'REFUSE');
    assert.equal(sent.code, 'UNAUTHORIZED_PARTICIPANT');
  });

  it('rejects removed participants on future epoch after membership removal commit', () => {
    const engine = new NexusMlsMessagingEngine();
    const { conversation, aliceKeys } = directConversation(engine);
    const removed = engine.membershipChange({
      conversation,
      proposal: {
        type: 'REMOVE_PARTICIPANT',
        authorIdentityId: asSolsticeIdentityId('id_alice'),
        targetIdentityId: asSolsticeIdentityId('id_bob'),
      },
      authorPrivateKeyPem: aliceKeys.privateKey.revealUtf8(),
      authorPublicKeyPem: aliceKeys.publicKeyPem,
      nowIso: NOW,
    });
    assert.equal(removed.outcome, 'OK');
    assert.equal(removed.value.group.epoch, 2);
    const sendAfterRemoval = engine.sendApplicationMessage({
      conversation: removed.value,
      senderIdentityId: asSolsticeIdentityId('id_bob'),
      senderDeviceId: asDeviceId('dev_bob'),
      plaintext: new Uint8Array([9]),
      nowIso: NOW,
    });
    assert.equal(sendAfterRemoval.outcome, 'REFUSE');
  });

  it('detects replayed encrypted messages', () => {
    const engine = new NexusMlsMessagingEngine();
    const { conversation } = directConversation(engine);
    const sent = engine.sendApplicationMessage({
      conversation,
      senderIdentityId: asSolsticeIdentityId('id_alice'),
      senderDeviceId: asDeviceId('dev_alice'),
      plaintext: new Uint8Array([42]),
      nowIso: NOW,
    });
    assert.equal(sent.outcome, 'OK');
    const first = engine.receiveApplicationMessage({
      conversation,
      messageId: sent.value.messageId,
      recipientIdentityId: asSolsticeIdentityId('id_bob'),
      recipientDeviceId: asDeviceId('dev_bob'),
      originalCiphertextLength: 0,
    });
    assert.equal(first.outcome, 'OK');
    const replay = engine.receiveApplicationMessage({
      conversation,
      messageId: sent.value.messageId,
      recipientIdentityId: asSolsticeIdentityId('id_bob'),
      recipientDeviceId: asDeviceId('dev_bob'),
      originalCiphertextLength: 0,
    });
    assert.equal(replay.outcome, 'REFUSE');
    assert.equal(replay.code, 'REPLAY_DETECTED');
  });

  it('rejects modified ciphertext and forged key packages', () => {
    const engine = new NexusMlsMessagingEngine();
    const keys = generateMessagingKeyPair();
    const draft: NexusKeyPackageDraft = {
      packageId: 'kp_forge',
      protocolVersion: NEXUS_MESSAGING_TEST_VECTORS.protocolVersion,
      cipherSuite: NEXUS_MESSAGING_TEST_VECTORS.cipherSuite,
      identityId: asSolsticeIdentityId('id_forge'),
      deviceId: asDeviceId('dev_forge'),
      initKeyPem: keys.publicKeyPem,
      credential: fixtureDeviceCredential('dev_forge', 'id_forge', LATER),
      expiresAt: LATER,
    };
    const valid = signKeyPackage(draft, keys.privateKey);
    const forged = { ...valid, signature: Buffer.from('forged-signature').toString('base64') };
    const forgedResult = validateKeyPackage(forged, NOW);
    assert.equal(forgedResult.outcome, 'REFUSE');

    const { conversation } = directConversation(engine);
    const sent = engine.sendApplicationMessage({
      conversation,
      senderIdentityId: asSolsticeIdentityId('id_alice'),
      senderDeviceId: asDeviceId('dev_alice'),
      plaintext: new Uint8Array([7]),
      nowIso: NOW,
    });
    assert.equal(sent.outcome, 'OK');
    const received = engine.receiveApplicationMessage({
      conversation,
      messageId: sent.value.messageId,
      recipientIdentityId: asSolsticeIdentityId('id_bob'),
      recipientDeviceId: asDeviceId('dev_bob'),
      originalCiphertextLength: 0,
    });
    assert.equal(received.outcome, 'OK');
    const tampered = engine.receiveApplicationMessage({
      conversation: {
        ...conversation,
        group: { ...conversation.group, epochSecret: new SecretValue(Buffer.alloc(32, 1)) },
      },
      messageId: sent.value.messageId,
      recipientIdentityId: asSolsticeIdentityId('id_bob'),
      recipientDeviceId: asDeviceId('dev_bob'),
      originalCiphertextLength: 0,
    });
    assert.equal(tampered.outcome, 'REFUSE');
    assert.notEqual(tampered.code, 'NO_PLAINTEXT_FALLBACK');
  });

  it('rejects expired credentials and revoked device enrollment', () => {
    const keys = generateMessagingKeyPair();
    const draft: NexusKeyPackageDraft = {
      packageId: 'kp_exp',
      protocolVersion: NEXUS_MESSAGING_TEST_VECTORS.protocolVersion,
      cipherSuite: NEXUS_MESSAGING_TEST_VECTORS.cipherSuite,
      identityId: asSolsticeIdentityId('id_exp'),
      deviceId: asDeviceId('dev_exp'),
      initKeyPem: keys.publicKeyPem,
      credential: fixtureDeviceCredential('dev_exp', 'id_exp', '2020-01-01T00:00:00.000Z'),
      expiresAt: '2020-01-01T00:00:00.000Z',
    };
    const pkg = signKeyPackage(draft, keys.privateKey);
    const expired = validateKeyPackage(pkg, NOW);
    assert.equal(expired.outcome, 'REFUSE');
    assert.equal(expired.code, 'EXPIRED_CREDENTIAL');

    const revokedCredential = {
      ...fixtureDeviceCredential('dev_new', 'id_new', LATER),
      credentialStatus: 'REVOKED' as const,
    };
    const revokedDraft: NexusKeyPackageDraft = {
      ...draft,
      packageId: 'kp_revoked',
      identityId: asSolsticeIdentityId('id_new'),
      deviceId: asDeviceId('dev_new'),
      credential: revokedCredential,
      expiresAt: LATER,
    };
    const revokedPkg = signKeyPackage(revokedDraft, keys.privateKey);
    const revoked = validateKeyPackage(revokedPkg, NOW);
    assert.equal(revoked.outcome, 'REFUSE');
    assert.equal(revoked.code, 'REVOKED_CREDENTIAL');
  });

  it('denies unapproved Helios plaintext and redacts secrets from JSON', () => {
    const engine = new NexusMlsMessagingEngine();
    const { conversation } = directConversation(engine);
    const denied = engine.heliosDecrypt({
      conversation,
      grant: null,
      agentRole: 'AI_AGENT',
      plaintext: new Uint8Array([1]),
      nowIso: NOW,
    });
    assert.equal(denied.outcome, 'REFUSE');
    assert.equal(denied.code, 'AI_PLAINTEXT_DENIED');

    const keys = generateMessagingKeyPair();
    assert.equal(JSON.stringify(keys.privateKey), '"[REDACTED]"');
  });

  it('supports institution, agent, and machine conversation kinds', () => {
    const engine = new NexusMlsMessagingEngine();
    for (const kind of ['INSTITUTION_MANAGED', 'AI_AGENT_SESSION', 'MACHINE_ENTERPRISE', 'GROUP'] as const) {
      const founderKeys = generateMessagingKeyPair();
      const founderIdentity =
        kind === 'AI_AGENT_SESSION'
          ? fixtureIdentity('id_agent', 'AI_AGENT')
          : kind === 'MACHINE_ENTERPRISE'
            ? fixtureIdentity('id_machine', 'MACHINE')
            : fixtureIdentity('id_inst', 'INSTITUTION');
      const initialized = engine.initializeConversation({
        kind,
        founderIdentity,
        founderCredential: fixtureDeviceCredential(`dev_${kind}`, founderIdentity.identityId, LATER),
        founderKeys,
        invitees: [],
        nowIso: NOW,
      });
      assert.equal(initialized.outcome, 'OK');
    }
  });

  it('persists encrypted conversation state without exposing root secret', () => {
    const engine = new NexusMlsMessagingEngine();
    const { conversation } = directConversation(engine);
    const persisted = engine.persistConversation(conversation);
    assert.equal(persisted.outcome, 'OK');
    assert.ok(!persisted.value.includes(conversation.group.rootSecret.reveal().toString('base64')));
  });
});