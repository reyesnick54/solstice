import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '../packages/domain/src/time.ts';
import { atlasSimulationHmacHex } from '../packages/sunrey-chain/src/atlas/institutional-state/signing-simulation.ts';
import {
  accountStateRootFromInputs,
  assertInstitutionalStateCommitment,
  buildAnchorBatchRecord,
  buildInstitutionalMembershipProof,
  buildInstitutionalStateCommitment,
  assertAtlasProofPrivacySafe,
  buildPrivacyAwareProofBundle,
  commitAuthorizedAccountScope,
  commitInstitutionalPolicy,
  describeCryptoAgility,
  evaluateInstitutionalEvidence,
  exportInstitutionalProof,
  institutionalSourceSignatureMaterial,
  resolveAnchoringConfig,
  shouldAnchorBatch,
  signInstitutionAttestation,
  verifyEpochConsistency,
  verifyExportedInstitutionalProof,
  verifyHistoricalStateCommitment,
  verifyInstitutionalMembershipProof,
  verifyInstitutionAttestation,
} from '../packages/sunrey-chain/src/atlas/institutional-state/index.ts';

const NOW = asUtcInstant('2026-11-28T10:00:00.000Z');
const INSTITUTION = 'inst:simulation-bank-a';

function credentialFixture(id: string, revoked = false, expiresAt = '2027-01-01T00:00:00.000Z') {
  return Object.freeze({
    credentialId: id,
    institutionId: INSTITUTION,
    publicKeyFingerprint: `fp:${id}`,
    issuedAt: '2026-01-01T00:00:00.000Z',
    expiresAt,
    revokedAt: revoked ? '2026-06-01T00:00:00.000Z' : null,
  });
}

function secretFixture(credentialId: string) {
  return Object.freeze({
    credentialId,
    institutionId: INSTITUTION,
    secretUtf8: `atlas-test-secret-${credentialId}`,
  });
}

function baseSnapshot(previous: string | null, epoch: bigint, snapshotSuffix: string) {
  return buildInstitutionalStateCommitment({
    institutionId: INSTITUTION,
    stateEpoch: epoch,
    snapshotId: `snap-${snapshotSuffix}`,
    snapshotTimestamp: NOW,
    authorizedAccountRefs: ['acct-alpha', 'acct-beta'],
    accounts: [
      {
        accountScopeRef: 'acct-alpha',
        currencyCode: 'USD',
        totalMinor: 1_500_00n,
        classBreakdownMinor: { AVAILABLE: 1_000_00n, HELD: 500_00n },
      },
      {
        accountScopeRef: 'acct-beta',
        currencyCode: 'USD',
        totalMinor: 2_000_00n,
        classBreakdownMinor: { AVAILABLE: 2_000_00n },
      },
    ],
    policyVersion: 'policy-v1',
    policyBody: { assurance: 'simulation' },
    sourceEvidenceHashes: ['a'.repeat(64), 'b'.repeat(64)],
    previousCommitmentRef: previous,
    commitmentAlgorithmId: 'SHA256_COMMIT_V1',
    institutionAttestationRef: null,
  });
}

describe('SFF3-008 — ATLAS institutional state commitment and evidence verification', () => {
  it('valid commitments and inclusion proofs verify successfully', () => {
    const commitment = baseSnapshot(null, 1n, '001');
    assert.equal(assertInstitutionalStateCommitment(commitment), true);
    const { root, leaves } = accountStateRootFromInputs(INSTITUTION, [
      {
        accountScopeRef: 'acct-alpha',
        currencyCode: 'USD',
        totalMinor: 1_500_00n,
        classBreakdownMinor: { AVAILABLE: 1_000_00n, HELD: 500_00n },
      },
      {
        accountScopeRef: 'acct-beta',
        currencyCode: 'USD',
        totalMinor: 2_000_00n,
        classBreakdownMinor: { AVAILABLE: 2_000_00n },
      },
    ]);
    assert.equal(commitment.accountStateRoot, root);
    const proof = buildInstitutionalMembershipProof(leaves, 0);
    assert.equal(verifyInstitutionalMembershipProof(root, proof), true);
  });

  it('rejects tampered state commitments', () => {
    const commitment = baseSnapshot(null, 1n, '002');
    const tampered = Object.freeze({
      ...commitment,
      accountStateRoot: 'f'.repeat(64),
    });
    assert.equal(assertInstitutionalStateCommitment(tampered), false);
  });

  it('rejects invalid inclusion proofs', () => {
    const commitment = baseSnapshot(null, 1n, '003');
    const { root, leaves } = accountStateRootFromInputs(INSTITUTION, [
      {
        accountScopeRef: 'acct-alpha',
        currencyCode: 'USD',
        totalMinor: 1_500_00n,
        classBreakdownMinor: { AVAILABLE: 1_000_00n, HELD: 500_00n },
      },
    ]);
    const proof = buildInstitutionalMembershipProof(leaves, 0);
    const forged = Object.freeze({ ...proof, leafValueHex: 'e'.repeat(64) });
    assert.equal(verifyInstitutionalMembershipProof(root, forged), false);
  });

  it('rejects forged institutional signatures and revoked credentials', () => {
    const commitment = baseSnapshot(null, 1n, '004');
    const credential = credentialFixture('cred-1');
    const secret = secretFixture('cred-1');
    const attestation = signInstitutionAttestation(commitment, credential, secret, NOW);
    const invalid = verifyInstitutionAttestation({
      attestation: Object.freeze({ ...attestation, signatureHex: '0'.repeat(64) }),
      credential,
      signingSecret: secret,
      nowUtc: NOW,
    });
    assert.equal(invalid.valid, false);

    const revokedCredential = credentialFixture('cred-1', true);
    const revoked = verifyInstitutionAttestation({
      attestation,
      credential: revokedCredential,
      signingSecret: secret,
      nowUtc: NOW,
    });
    assert.equal(revoked.valid, false);
    assert.match(revoked.reasons.join(','), /CREDENTIAL_REVOKED/);
  });

  it('rejects expired credentials and replayed attestations', () => {
    const commitment = baseSnapshot(null, 1n, '005');
    const credential = credentialFixture('cred-2', false, '2025-01-01T00:00:00.000Z');
    const secret = secretFixture('cred-2');
    const attestation = signInstitutionAttestation(commitment, credential, secret, NOW);
    const expired = verifyInstitutionAttestation({
      attestation,
      credential,
      signingSecret: secret,
      nowUtc: NOW,
    });
    assert.equal(expired.valid, false);
    assert.match(expired.reasons.join(','), /CREDENTIAL_EXPIRED/);

    const replayCredential = credentialFixture('cred-replay');
    const replaySecret = secretFixture('cred-replay');
    const replayAttestation = signInstitutionAttestation(commitment, replayCredential, replaySecret, NOW);
    const replay = evaluateInstitutionalEvidence(
      {
        institutionId: INSTITUTION,
        accountScopeCommitment: commitment.accountScopeCommitment,
        policyCommitment: commitment.policyCommitment,
        credentials: [replayCredential],
        sources: [],
        commitment,
        attestation: replayAttestation,
        reconciliationComplete: false,
        independentlyCorroborated: false,
        nowUtc: NOW,
      },
      {
        signingSecrets: [replaySecret],
        priorAttestations: [
          Object.freeze({
            ...replayAttestation,
            attestationId: 'other-id',
          }),
        ],
      },
      ['acct-alpha', 'acct-beta'],
    );
    assert.match(replay.reasons.join(','), /ATTESTATION_REPLAYED/);
  });

  it('detects mismatched account scopes and inconsistent snapshots', () => {
    const commitment = baseSnapshot(null, 1n, '006');
    const scopeMismatch = evaluateInstitutionalEvidence(
      {
        institutionId: INSTITUTION,
        accountScopeCommitment: commitAuthorizedAccountScope(INSTITUTION, ['acct-alpha']),
        policyCommitment: commitment.policyCommitment,
        credentials: [],
        sources: [],
        commitment,
        attestation: null,
        reconciliationComplete: false,
        independentlyCorroborated: false,
        nowUtc: NOW,
      },
      { signingSecrets: [] },
      ['acct-alpha', 'acct-beta'],
    );
    assert.match(scopeMismatch.reasons.join(','), /ACCOUNT_SCOPE_MISMATCH/);

    const first = baseSnapshot(null, 1n, '007a');
    const broken = baseSnapshot(first.commitmentHash, 2n, '007b');
    const inconsistent = verifyEpochConsistency(first, Object.freeze({ ...broken, snapshotId: first.snapshotId }));
    assert.equal(inconsistent.consistent, false);
  });

  it('prevents privacy leakage through commitments and exported proofs', () => {
    const commitment = baseSnapshot(null, 1n, '008');
    const bundle = buildPrivacyAwareProofBundle({
      purpose: 'REGULATOR_SCOPE_CHECK',
      commitment,
      assurance: {
        classification: 'COMMITMENT_VERIFIED',
        reasons: Object.freeze([]),
        commitmentIntact: true,
        economicTruthProven: false,
      },
      membershipProof: null,
    });
    assert.equal(JSON.stringify(bundle).includes('acct-alpha'), false);
    assert.equal(JSON.stringify(bundle).includes('150000'), false);
    assert.throws(() => assertAtlasProofPrivacySafe({ rawAccountId: 'acct-alpha' }));
  });

  it('verifies historical proof chains without implying transaction validity', () => {
    const first = baseSnapshot(null, 1n, '009a');
    const second = baseSnapshot(first.commitmentHash, 2n, '009b');
    assert.equal(verifyHistoricalStateCommitment(first, null).valid, true);
    assert.equal(verifyHistoricalStateCommitment(second, first).valid, true);
    const epoch = verifyEpochConsistency(first, second);
    assert.equal(epoch.consistent, true);
    assert.match(epoch.disclaimer, /does not prove/);
  });

  it('operates during blockchain unavailability with configurable anchoring', () => {
    const commitment = baseSnapshot(null, 1n, '010');
    const config = resolveAnchoringConfig({ anchorWhenChainUnavailable: false });
    assert.equal(shouldAnchorBatch(config, 4, 400_000, false), false);
    const record = buildAnchorBatchRecord({ commitments: [commitment], sealedAt: NOW }, false);
    assert.equal(record.chainAvailable, false);
    assert.equal(record.commitmentHashes.length, 1);
  });

  it('benchmarks proof export and verification APIs', () => {
    const commitment = baseSnapshot(null, 1n, '011');
    const credential = credentialFixture('cred-bench');
    const secret = secretFixture('cred-bench');
    const attestation = signInstitutionAttestation(commitment, credential, secret, NOW);
    const source = {
      sourceId: 'ledger-feed',
      sequenceNumber: 1n,
      evidenceCommitmentHash: 'c'.repeat(64),
      observedAt: '2026-11-28T09:00:00.000Z',
      credentialId: 'cred-bench',
      signatureHex: atlasSimulationHmacHex(
        secret.secretUtf8,
        institutionalSourceSignatureMaterial({
          sourceId: 'ledger-feed',
          sequenceNumber: 1n,
          evidenceCommitmentHash: 'c'.repeat(64),
          observedAt: '2026-11-28T09:00:00.000Z',
          credentialId: 'cred-bench',
          signatureHex: '',
        }),
      ),
    };
    const { root, leaves } = accountStateRootFromInputs(INSTITUTION, [
      {
        accountScopeRef: 'acct-alpha',
        currencyCode: 'USD',
        totalMinor: 1_500_00n,
        classBreakdownMinor: { AVAILABLE: 1_000_00n, HELD: 500_00n },
      },
    ]);
    const exported = exportInstitutionalProof({
      purpose: 'AUDITOR_INTEGRITY',
      commitment,
      leaves,
      leafOrdinal: 0,
      context: {
        institutionId: INSTITUTION,
        accountScopeCommitment: commitment.accountScopeCommitment,
        policyCommitment: commitment.policyCommitment,
        credentials: [credential],
        sources: [source],
        commitment,
        attestation,
        reconciliationComplete: true,
        independentlyCorroborated: true,
        nowUtc: NOW,
      },
      secrets: { signingSecrets: [secret] },
      authorizedAccountRefs: ['acct-alpha', 'acct-beta'],
    });
    assert.ok(exported.generationMs >= 0);
    const verified = verifyExportedInstitutionalProof({
      bundle: exported.bundle,
      accountStateRoot: root,
    });
    assert.equal(verified.valid, true);
    assert.ok(verified.verificationMs >= 0);
    const agility = describeCryptoAgility('SHA256_COMMIT_V1', 'SHA256_COMMIT_V1_PQ_READY');
    assert.equal(agility.independentlyAssessedPostQuantum, false);
    assert.equal(
      commitInstitutionalPolicy('policy-v1', { assurance: 'simulation' }),
      commitment.policyCommitment,
    );
  });

  it('detects modified state roots after account mutation', () => {
    const commitment = baseSnapshot(null, 1n, '012');
    const { root: modified } = accountStateRootFromInputs(INSTITUTION, [
      {
        accountScopeRef: 'acct-alpha',
        currencyCode: 'USD',
        totalMinor: 1_600_00n,
        classBreakdownMinor: { AVAILABLE: 1_600_00n },
      },
      {
        accountScopeRef: 'acct-beta',
        currencyCode: 'USD',
        totalMinor: 2_000_00n,
        classBreakdownMinor: { AVAILABLE: 2_000_00n },
      },
    ]);
    assert.notEqual(commitment.accountStateRoot, modified);
  });
});