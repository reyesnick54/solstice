/**
 * SFF3-059 acceptance — integrated performance and security qualification.
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../packages/config/src/flags.ts';
import {
  SFF3_059_REFERENCE,
  SFF3_PERFORMANCE_QUALIFICATION_CAPABILITY,
  SFF3_WORKLOAD_PROFILES,
} from '../packages/sovereign-financial-fabric/src/sff3-performance-qualification/index.ts';
import { runSff3Qualification } from '../performance/sff3/harness.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-059 — Performance and Security Qualification', () => {
  it('1. simulation posture and documentation', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(SFF3_PERFORMANCE_QUALIFICATION_CAPABILITY.productionActivated, false);
    assert.equal(SFF3_059_REFERENCE, 'SFF3-059');
    assert.equal(existsSync(join(ROOT, 'docs/sff3/sff3-059-performance-security-qualification.md')), true);
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/chunks/sff3-059-performance-security-qualification.json')),
      true,
    );
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/sff-3.0/SFF3-059_INTEGRATED_PERFORMANCE_SECURITY_QUALIFICATION_REPORT.md')),
      true,
    );
    assert.equal(SFF3_WORKLOAD_PROFILES.length, 10);
  });

  it('2. CI qualification harness produces measured matrix', async () => {
    const { report } = await runSff3Qualification({ profile: 'ci' });
    assert.equal(report.measured, true);
    assert.equal(report.reference, 'SFF3-059');
    assert.ok(report.matrix.length >= 12);
    assert.ok(report.environment.sourceCommit !== 'unknown');
    const inv = report.matrix.find((r) => r.requirementId === 'PERF-INV-001');
    assert.ok(inv);
    assert.equal(inv!.disposition, 'PASSED');
    const crypto = report.matrix.find((r) => r.requirementId === 'SEC-CRYPTO-001');
    assert.ok(crypto);
    assert.equal(crypto!.disposition, 'PASSED');
  });
});