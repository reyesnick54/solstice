import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  allAssuranceStatesMapToCanonical,
  assuranceSignAllowed,
  canAssuranceTransition,
} from '@solstice/security';

import {
  SFF3_CRYPTOGRAPHIC_ASSURANCE_CAPABILITY,
  buildCryptographicAssuranceReport,
  commitmentAuditPasses,
  negativeVectorsPass,
  nexusE2eAuditPasses,
  negotiateWithDowngradeProtection,
  randomnessAuditPasses,
} from './index.ts';

describe('SFF3-056 cryptographic assurance', () => {
  it('capability posture is simulation-only', () => {
    assert.equal(SFF3_CRYPTOGRAPHIC_ASSURANCE_CAPABILITY.reference, 'SFF3-056');
    assert.equal(SFF3_CRYPTOGRAPHIC_ASSURANCE_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(SFF3_CRYPTOGRAPHIC_ASSURANCE_CAPABILITY.claimsQuantumProof, false);
    assert.equal(SFF3_CRYPTOGRAPHIC_ASSURANCE_CAPABILITY.plaintextFallbackPermitted, false);
  });

  it('assurance key lifecycle maps to canonical states', () => {
    assert.equal(allAssuranceStatesMapToCanonical(), true);
    assert.equal(assuranceSignAllowed('COMPROMISED'), false);
    assert.equal(canAssuranceTransition('ACTIVE', 'ROTATION_PENDING'), true);
    assert.equal(canAssuranceTransition('DESTROYED', 'ACTIVE'), false);
  });

  it('audits and negative vectors pass', () => {
    assert.equal(nexusE2eAuditPasses(), true);
    assert.equal(commitmentAuditPasses(), true);
    assert.equal(randomnessAuditPasses(), true);
    assert.equal(negativeVectorsPass(), true);
  });

  it('rejects plaintext suite negotiation', () => {
    const result = negotiateWithDowngradeProtection({
      clientSuites: ['plaintext', 'sunrey-ed25519-v1'],
      serverMinimumSuite: 'sunrey-ed25519-v1',
      protocolVersion: 'sunrey.protocol-0',
      keyPurpose: 'TRANSACTION_SIGNING',
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.reason, 'DOWNGRADE_REJECTED');
    }
  });

  it('builds assurance report', () => {
    const report = buildCryptographicAssuranceReport();
    assert.equal(report.reference, 'SFF3-056');
    assert.ok(report.assetCount > 10);
    assert.equal(report.environment, 'simulation');
    assert.equal(report.experimentalPqClassified, true);
  });
});