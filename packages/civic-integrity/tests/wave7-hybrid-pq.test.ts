import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';

import {
  SUITE_SUNREY_ED25519_V1,
  SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1,
  SUITE_SUNREY_MLDSA_65_V1,
  createDefaultCryptoSuiteRegistry,
  createEd25519SignatureProvider,
  createMlDsa65Provider,
  createSignedBinding,
  signHybrid,
  verifyHybrid,
} from '@solstice/security';

import {
  SKYREY_PRIVACY_HYBRID_PROFILE_DOMAIN,
  SKYREY_PRIVACY_HYBRID_SUITE_ID,
  skyreyPrivacyHybridSuiteRegistered,
} from '../src/privacy/hybrid-pq.ts';

describe('P7.9 SkyRey Wave 7 hybrid PQ settlement profile', () => {
  it('registers the civic hybrid suite id from privacy params', () => {
    assert.equal(skyreyPrivacyHybridSuiteRegistered(), true);
    assert.equal(SKYREY_PRIVACY_HYBRID_SUITE_ID, 'sunrey-hybrid-ed25519-mldsa-v1');
    const reg = createDefaultCryptoSuiteRegistry();
    const suite = reg.get(SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1);
    assert.equal(suite.ok, true);
  });

  it('signs and verifies settlement payloads under the Wave 7 domain', async () => {
    const seed = createHash('sha256').update('wave7-hybrid-pq-test-seed-001').digest('hex');
    const pqSeed = createHash('sha256').update('wave7-hybrid-pq-pq-component').digest('hex');
    const payload = Buffer.from('settled-work-epoch-root:v1:fixture', 'utf8');
    const classical = createEd25519SignatureProvider();
    const pq = createMlDsa65Provider();
    const classicalKeys = classical.fromSeed(seed, 'TRANSACTION_SIGNING', SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1, 'skyrey-civic');
    const pqKeys = pq.fromSeed(pqSeed, 'TRANSACTION_SIGNING', SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1, 'skyrey-civic-pq');
    assert.equal(classicalKeys.ok, true);
    assert.equal(pqKeys.ok, true);
    if (!classicalKeys.ok || !pqKeys.ok) return;

    const signed = signHybrid({
      suiteId: SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1,
      protocolVersion: 'sunrey-protocol-0',
      domain: SKYREY_PRIVACY_HYBRID_PROFILE_DOMAIN,
      networkId: 'sunrey-sim',
      chainId: 'sunrey-sim',
      payload,
      verificationPolicy: 'REQUIRE_ALL',
      classical: {
        provider: classical,
        publicKey: classicalKeys.value.publicKey,
        privateKey: classicalKeys.value.privateKey,
      },
      postQuantum: {
        provider: pq,
        publicKey: pqKeys.value.publicKey,
        privateKey: pqKeys.value.privateKey,
      },
    });
    assert.equal(signed.ok, true);
    if (!signed.ok) return;

    const binding = createSignedBinding({
      networkId: 'sunrey-sim',
      chainId: 'sunrey-sim',
      protocolVersion: 'sunrey-protocol-0',
      algorithmId: 'Ed25519',
      suiteId: SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1,
      keyPurpose: 'TRANSACTION_SIGNING',
      messageDomain: SKYREY_PRIVACY_HYBRID_PROFILE_DOMAIN,
      payload,
    });
    void binding;

    const verified = verifyHybrid({
      suiteId: SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1,
      protocolVersion: 'sunrey-protocol-0',
      domain: SKYREY_PRIVACY_HYBRID_PROFILE_DOMAIN,
      networkId: 'sunrey-sim',
      chainId: 'sunrey-sim',
      payload,
      envelope: signed.value,
      classicalProvider: classical,
      postQuantumProvider: pq,
      verificationPolicy: 'REQUIRE_ALL',
    });
    assert.equal(verified.ok, true);
  });
});