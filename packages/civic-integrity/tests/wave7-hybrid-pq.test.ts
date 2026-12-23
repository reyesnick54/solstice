import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';

import { systemClock } from '@solstice/config';
import { EvidenceVault } from '@solstice/evidence';
import {
  CRYPTOGRAPHIC_INVENTORY,
  openEnvelopeHybridKemWithClassicalOnlyMaster,
  signHybrid,
  SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1,
  verifyHybrid,
  createEd25519SignatureProvider,
  createMlDsa65Provider,
} from '@solstice/security';

import {
  coSignPrivacyPlaneRecord,
  generateHybridKemKeyPair,
  hybridIssuerRegistryCoSignature,
  openPrivacyBlob,
  registerAttestationKey,
  registerVoucherAuthority,
  sealPrivacyBlob,
  sealPrivacyHybridCoSignature,
  verifyPrivacyHybridCoSignature,
} from '../src/privacy/index.ts';
import type { VerifierIssuerRegistryEvent } from '../src/verification/identity.ts';

const CLASSICAL_SEED = 'aa'.repeat(32);
const PQ_SEED = 'bb'.repeat(32);

describe('P7.9 hybrid PQ privacy plane', () => {
  it('hybrid signatures verify and reject tampered components', () => {
    const keys = {
      classicalSeedHex: CLASSICAL_SEED,
      postQuantumSeedHex: PQ_SEED,
    };
    const co = coSignPrivacyPlaneRecord({
      recordKind: 'test.record',
      recordDigest: 'ab'.repeat(32),
      keys,
      keyId: 'gov-privacy-hybrid',
    });
    assert.equal(verifyPrivacyHybridCoSignature(co), true);

    const classical = createEd25519SignatureProvider();
    const pq = createMlDsa65Provider(true);
    const brokenClassical = {
      ...co.hybrid,
      classicalSignature: { ...co.hybrid.classicalSignature, signatureHex: '00'.repeat(64) },
    };
    const broken = { ...co, hybrid: brokenClassical };
    assert.equal(verifyPrivacyHybridCoSignature(broken), false);

    const common = {
      suiteId: SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1,
      protocolVersion: 'sunrey-protocol-0',
      domain: co.hybrid.domain,
      networkId: 'sunrey-sim',
      chainId: 'sunrey-sim-0',
      payload: 'direct-hybrid-body',
      verificationPolicy: 'REQUIRE_ALL' as const,
    };
    const cKey = classical.fromSeed(CLASSICAL_SEED, 'GOVERNANCE_SIGNING', SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1, 'k1');
    const pKey = pq.fromSeed(PQ_SEED, 'GOVERNANCE_SIGNING', SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1, 'k1-pq');
    assert.equal(cKey.ok && pKey.ok, true);
    if (!cKey.ok || !pKey.ok) return;
    const envelope = signHybrid({
      ...common,
      classical: { provider: classical, publicKey: cKey.value.publicKey, privateKey: cKey.value.privateKey },
      postQuantum: { provider: pq, publicKey: pKey.value.publicKey, privateKey: pKey.value.privateKey },
    });
    assert.equal(envelope.ok, true);
    if (!envelope.ok) return;
    const tamperedPq = {
      ...envelope.value,
      postQuantumSignature: { ...envelope.value.postQuantumSignature, signatureHex: '11'.repeat(400) },
    };
    assert.equal(
      verifyHybrid({
        ...common,
        envelope: tamperedPq,
        classicalProvider: classical,
        postQuantumProvider: pq,
      }).ok,
      false,
    );
  });

  it('sealed state round-trips only with hybrid KEM secret', () => {
    const kem = generateHybridKemKeyPair(createHash('sha256').update('psi-e-seal').digest());
    const blob = sealPrivacyBlob({
      blobId: 'psi-e-epoch-001',
      purpose: 'PSI_E_MAPPING',
      plaintext: { epochPseudonym: 'ep-fixture', recordPseudonym: 'rp-fixture' },
      recipientPublicKey: kem.publicKey,
      keyId: 'operator-privacy-seal',
      keyVersion: 1,
    });
    const opened = openPrivacyBlob<{ readonly epochPseudonym: string }>(kem.secretKey, blob);
    assert.equal(opened.epochPseudonym, 'ep-fixture');

    const classicalOnly = Buffer.from(createHash('sha256').update('not-kem').digest());
    const fail = openEnvelopeHybridKemWithClassicalOnlyMaster(classicalOnly, blob.envelope);
    assert.equal(fail.ok, false);
  });

  it('attestation, voucher, and issuer registry hybrids seal to Evidence Vault', () => {
    const keys = { classicalSeedHex: CLASSICAL_SEED, postQuantumSeedHex: PQ_SEED };
    const att = registerAttestationKey({
      attestationKeyId: 'attest-fixture-001',
      keys,
      governingKeyId: 'gov-attest',
    });
    const voucher = registerVoucherAuthority({
      authorityId: 'voucher-authority-fixture',
      keys,
      governingKeyId: 'gov-voucher',
    });
    assert.equal(verifyPrivacyHybridCoSignature(att.coSignature), true);
    assert.equal(verifyPrivacyHybridCoSignature(voucher.coSignature), true);

    const event = {
      sequence: 0,
      op: 'ADD' as const,
      issuer: { issuerId: 'issuer-fixture', suiteId: 'sunrey-ed25519-v1', publicKeyHex: 'cc'.repeat(32) },
      approvers: Object.freeze(['a', 'b']),
      eventDigest: 'dd'.repeat(32),
    } satisfies VerifierIssuerRegistryEvent;
    const issuerCo = hybridIssuerRegistryCoSignature({
      event,
      issuerKeys: keys,
      issuerId: 'issuer-fixture',
      governingKeyId: 'gov-issuer',
    });
    const vault = new EvidenceVault(systemClock);
    sealPrivacyHybridCoSignature(vault, issuerCo, systemClock);
    assert.equal(vault.count(), 1);
  });

  it('crypto inventory documents SkyRey privacy hybrid profiles', () => {
    const ids = CRYPTOGRAPHIC_INVENTORY.map((row) => row.id);
    assert.equal(ids.includes('skyrey-privacy-hybrid-signing'), true);
    assert.equal(ids.includes('skyrey-privacy-hybrid-kem-seal'), true);
  });
});