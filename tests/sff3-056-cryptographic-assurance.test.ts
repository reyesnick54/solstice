/**
 * SFF3-056 acceptance — Cryptographic Assurance and Post-Quantum Migration.
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../packages/config/src/flags.ts';
import {
  SFF3_CRYPTOGRAPHIC_ASSURANCE_CAPABILITY,
  buildCryptographicAssuranceReport,
  negativeVectorsPass,
  nexusE2eAuditPasses,
  runNegativeSignatureVectors,
  runSff3CryptographicBenchmarks,
} from '../packages/sovereign-financial-fabric/src/cryptographic-assurance/index.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-056 acceptance — cryptographic assurance', () => {
  it('simulation posture and canonical artifacts', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(SFF3_CRYPTOGRAPHIC_ASSURANCE_CAPABILITY.productionActivated, false);
    assert.equal(SFF3_CRYPTOGRAPHIC_ASSURANCE_CAPABILITY.mayGrantCustodyFromMessagingKey, false);
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/chunks/sff3-056-cryptographic-assurance.json')),
      true,
    );
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/sff-3.0/SFF3-056_CRYPTOGRAPHIC_ASSURANCE_REPORT.md')),
      true,
    );
    assert.equal(existsSync(join(ROOT, 'docs/security/cryptographic-inventory.md')), true);
  });

  it('integrated audits pass', () => {
    assert.equal(nexusE2eAuditPasses(), true);
    assert.equal(negativeVectorsPass(), true);
    const vectors = runNegativeSignatureVectors();
    assert.ok(vectors.every((row) => row.pass));
  });

  it('benchmarks produce measurements', () => {
    const rows = runSff3CryptographicBenchmarks();
    assert.ok(rows.length > 0);
    assert.ok(rows.some((row) => row.operation.includes('sign') || row.operation.includes('verify')));
  });

  it('assurance report is release-aware', () => {
    const report = buildCryptographicAssuranceReport(ROOT);
    assert.equal(report.reference, 'SFF3-056');
    assert.equal(report.environment, 'simulation');
    assert.ok(report.verifiedControls.length > 0);
    assert.equal(report.releaseQualificationBlocked, report.identifiedWeaknesses.length > 0);
  });
});