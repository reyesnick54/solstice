/**
 * Wave 11 / P11.9 — external audit package and remediation tracker.
 */

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  AUDIT_PACKAGE_SCHEMA,
  buildExternalAuditPackage,
} from '../packages/civic-integrity/src/assurance/audit-package.ts';
import {
  checkSkyreyFindings,
  loadSkyreyFindings,
  openCriticalHighFindings,
  type SkyreyFinding,
  type SkyreyFindingsTracker,
} from '../packages/civic-integrity/src/assurance/findings.ts';

const ROOT = join(import.meta.dirname, '..');
const { buildCivicCycloneDxSbom } = await import('../scripts/sunrey-testnet-sbom.mjs');

function tracker(findings: SkyreyFinding[]): SkyreyFindingsTracker {
  return { schema: 'sunrey.skyrey.findings.v1', legalReviewState: 'RESEARCH_REQUIRED', findings };
}

const base: SkyreyFinding = Object.freeze({
  findingId: 'T-1',
  source: 'INTERNAL',
  severity: 'MEDIUM',
  area: 'test',
  title: 'fixture',
  description: 'fixture',
  status: 'OPEN',
  ownerRole: 'SECURITY',
  dueDate: '2027-01-01',
  fixCommit: null,
  regressionTest: null,
  acceptedBy: null,
  evidence: [],
});

describe('P11.9 SkyRey audit package and findings', () => {
  it('the seeded findings pass the checker', () => {
    const t = loadSkyreyFindings(ROOT);
    assert.deepEqual(checkSkyreyFindings(ROOT, t), []);
    assert.ok(t.findings.some((f) => f.status === 'FIXED'));
    assert.ok(t.findings.some((f) => f.status === 'OPEN'));
    // The single-process testimony quorum stays an OPEN HIGH, so the audit package is not ready.
    assert.ok(openCriticalHighFindings(t).some((f) => f.findingId === 'SKY-F-021'));
  });

  it('the checker rejects FIXED without a test, ACCEPTED_RISK without approval, and one-approver HIGH risks', () => {
    const noTest = checkSkyreyFindings(ROOT, tracker([{ ...base, status: 'FIXED' }]));
    assert.ok(noTest.some((p) => p.includes('FIXED needs a regression test')));
    const missingTest = checkSkyreyFindings(ROOT, tracker([{ ...base, status: 'FIXED', regressionTest: { file: 'tests/skyrey-fuzz.test.ts', name: 'no such test' } }]));
    assert.ok(missingTest.some((p) => p.includes('not found')));
    const noApproval = checkSkyreyFindings(ROOT, tracker([{ ...base, status: 'ACCEPTED_RISK' }]));
    assert.ok(noApproval.some((p) => p.includes('approval record')));
    assert.ok(noApproval.some((p) => p.includes('expiry date')));
    const oneApprover = checkSkyreyFindings(
      ROOT,
      tracker([
        {
          ...base,
          severity: 'HIGH',
          status: 'ACCEPTED_RISK',
          acceptedBy: {
            expiresOnUtc: '2027-06-30T00:00:00.000Z',
            approvals: [{ approverId: 'a', role: 'SECURITY', approvedAtUtc: '2026-12-26T00:00:00.000Z', evidenceRef: 'x' }],
          },
        },
      ]),
    );
    assert.ok(oneApprover.some((p) => p.includes('two distinct approvers')));
    const openHigh = tracker([{ ...base, severity: 'HIGH' }]);
    assert.equal(openCriticalHighFindings(openHigh).length, 1);
  });

  it('the package builds deterministically and references only existing files', () => {
    const a = buildExternalAuditPackage(ROOT, buildCivicCycloneDxSbom);
    const b = buildExternalAuditPackage(ROOT, buildCivicCycloneDxSbom);
    assert.equal(a.manifest.digest, b.manifest.digest);
    assert.equal(a.manifest.schema, AUDIT_PACKAGE_SCHEMA);
    assert.equal(a.manifest.legalReviewState, 'RESEARCH_REQUIRED');
    for (const artifact of a.manifest.artifacts) {
      assert.equal(existsSync(join(ROOT, artifact.path)), true, artifact.path);
    }
    assert.ok(a.manifest.limitations.some((l) => l.includes('nothing here is audited')));
  });

  it('the crypto inventory matches the lockfiles', () => {
    const { cryptoInventory } = buildExternalAuditPackage(ROOT, buildCivicCycloneDxSbom);
    const lock = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8')) as { packages: Record<string, { version?: string }> };
    const pq = cryptoInventory.find((row) => row.library === '@noble/post-quantum');
    assert.ok(pq, 'hybrid KEM missing from inventory');
    assert.equal(pq.version, lock.packages['node_modules/@noble/post-quantum']?.version);
    const cargo = readFileSync(join(ROOT, 'packages/sunrey-chain/rust/Cargo.lock'), 'utf8');
    const sha2 = cryptoInventory.find((row) => row.library === 'crate sha2');
    assert.ok(sha2, 'Rust sha2 missing from inventory');
    assert.ok(cargo.includes(`name = "sha2"\nversion = "${sha2.version}"`));
    for (const row of cryptoInventory) assert.ok(row.usages.length > 0, row.primitive);
    for (const primitive of ['AES-256-GCM', 'Ed25519', 'SHA-256', 'Shamir secret sharing over GF(2^8) (0x11B)']) {
      assert.ok(cryptoInventory.some((row) => row.primitive === primitive), primitive);
    }
  });

  it('the SBOM is CycloneDX 1.5 with npm and Cargo components', () => {
    const sbom = buildCivicCycloneDxSbom(ROOT);
    assert.equal(sbom.bomFormat, 'CycloneDX');
    assert.equal(sbom.specVersion, '1.5');
    assert.ok(sbom.components.some((c) => c.purl.startsWith('pkg:npm/@noble/post-quantum@')));
    assert.ok(sbom.components.some((c) => c.purl.startsWith('pkg:cargo/sha2@')));
    for (const c of sbom.components) assert.match(c.purl, /^pkg:(npm|cargo)\/.+@.+$/);
    void createRequire;
  });
});
