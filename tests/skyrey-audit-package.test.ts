import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  AUDIT_PACKAGE_SCHEMA,
  buildExternalAuditPackage,
} from '../packages/civic-integrity/src/assurance/audit-package.ts';
import { assertThreatCoverage } from '../packages/civic-integrity/src/assurance/threat-coverage.ts';
import { loadRemediationTracker } from '../packages/civic-integrity/src/assurance/remediation-tracker.ts';

const ROOT = process.cwd();

describe('P11.9 SkyRey external audit package', () => {
  it('remediation tracker is present and has no OPEN blockers', () => {
    const tracker = loadRemediationTracker(ROOT);
    assert.equal(tracker.schema, 'sunrey.skyrey.remediation_tracker.v1');
    const open = tracker.findings.filter((row) => row.status === 'OPEN');
    assert.equal(open.length, 0);
  });

  it('threat coverage check passes with documented ACCEPTED_RISK waivers', () => {
    assert.doesNotThrow(() => assertThreatCoverage(ROOT));
  });

  it('audit package manifest references only existing files', () => {
    const pack = buildExternalAuditPackage(ROOT);
    assert.equal(pack.schema, AUDIT_PACKAGE_SCHEMA);
    assert.equal(pack.legalReviewState, 'RESEARCH_REQUIRED');
    for (const artifact of pack.artifacts) {
      assert.equal(existsSync(join(ROOT, artifact.path)), true, artifact.path);
      assert.match(artifact.sha256, /^[0-9a-f]{64}$/);
    }
  });

  it('audit package digest is stable across two builds', () => {
    const a = buildExternalAuditPackage(ROOT);
    const b = buildExternalAuditPackage(ROOT);
    assert.equal(a.digest, b.digest);
  });
});