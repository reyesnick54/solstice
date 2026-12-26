import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { digestCanonical } from '../packages/civic-integrity/src/assurance/canonical.ts';
import {
  AUDIT_PACKAGE_SCHEMA,
  buildSkyreyAuditPackageManifest,
  writeSkyreyAuditPackage,
} from '../packages/civic-integrity/src/assurance/audit-package.ts';
import { buildSkyreyCryptoInventory } from '../packages/civic-integrity/src/assurance/crypto-inventory.ts';
import {
  assertActivationTransition,
  parseSkyreyFindingsDocument,
  validateSkyreyFindingsDocument,
} from '../packages/civic-integrity/src/assurance/findings-check.ts';
import { FINDINGS_SCHEMA } from '../packages/civic-integrity/src/assurance/findings-types.ts';
import { defaultCounselPackRepoRoot } from '../packages/civic-integrity/src/assurance/counsel-pack.ts';
import { buildSkyreyCivicSbom } from '../scripts/sunrey-testnet-sbom.mjs';

const ROOT = defaultCounselPackRepoRoot();

describe('P11.9 SkyRey external audit package', () => {
  it('builds a deterministic audit package manifest', () => {
    const out = mkdtempSync(join(tmpdir(), 'skyrey-audit-'));
    try {
      const manifestA = writeSkyreyAuditPackage({
        repoRoot: ROOT,
        outDir: out,
        buildSbom: buildSkyreyCivicSbom,
        builtAtUtc: '2026-12-01T00:00:00.000Z',
        sourceCommit: 'deterministic-fixture',
      });
      const manifestB = writeSkyreyAuditPackage({
        repoRoot: ROOT,
        outDir: out,
        buildSbom: buildSkyreyCivicSbom,
        builtAtUtc: '2026-12-01T00:00:00.000Z',
        sourceCommit: 'deterministic-fixture',
      });
      assert.equal(manifestA.schema, AUDIT_PACKAGE_SCHEMA);
      assert.equal(manifestA.packageDigest, manifestB.packageDigest);
      const rebuilt = buildSkyreyAuditPackageManifest({
        repoRoot: ROOT,
        outDir: out,
        builtAtUtc: '2026-12-01T00:00:00.000Z',
        sourceCommit: 'deterministic-fixture',
      });
      assert.equal(rebuilt.packageDigest, manifestA.packageDigest);
      const digestBody = {
        schema: rebuilt.schema,
        packId: rebuilt.packId,
        legalReviewState: rebuilt.legalReviewState,
        scopeIndex: rebuilt.scopeIndex,
        artifacts: rebuilt.artifacts,
        activationNotice: rebuilt.activationNotice,
      };
      assert.equal(rebuilt.packageDigest, digestCanonical(digestBody));
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  it('pins @noble/post-quantum from the lockfile in the civic crypto inventory', () => {
    const inventory = buildSkyreyCryptoInventory({ repoRoot: ROOT });
    const noble = inventory.entries.find((row) => row.id === 'noble-post-quantum-hybrid');
    assert.ok(noble);
    assert.equal(noble!.version, '0.5.4');
  });

  it('emits a CycloneDX SBOM for civic contracts', () => {
    const sbom = buildSkyreyCivicSbom(ROOT) as {
      bomFormat: string;
      metadata: { component: { name: string } };
      components: { name: string }[];
    };
    assert.equal(sbom.bomFormat, 'CycloneDX');
    assert.equal(sbom.metadata.component.name, 'skyrey-civic-assurance');
    assert.ok(sbom.components.some((row) => row.name === '@noble/post-quantum'));
  });

  it('rejects invalid findings and accepts the seeded register', () => {
    const seeded = JSON.parse(readFileSync(join(ROOT, 'docs/assurance/skyrey-findings.json'), 'utf8'));
    const good = parseSkyreyFindingsDocument(seeded);
    assert.equal(good.document?.schema, FINDINGS_SCHEMA);
    assert.equal(validateSkyreyFindingsDocument(good.document!).length, 0);
    assert.doesNotThrow(() => assertActivationTransition(good.document!));

    const bad = parseSkyreyFindingsDocument({
      ...seeded,
      activationState: 'EVIDENCE_ASSEMBLED',
      findings: [
        ...seeded.findings,
        {
          id: 'SKYREY-INT-BAD',
          title: 'Open critical blocker',
          area: 'ASSURANCE',
          severity: 'CRITICAL',
          disposition: 'OPEN',
          summary: 'blocks assembly',
        },
      ],
    });
    assert.equal(bad.document, null);
    assert.ok(bad.issues.some((row) => row.code === 'ACTIVATION_BLOCKED'));

    const fixedMissing = parseSkyreyFindingsDocument({
      ...seeded,
      findings: seeded.findings.map((row: { id: string; regressionTestName?: string }) =>
        row.id === 'SKYREY-INT-001'
          ? { ...row, regressionTestName: '' }
          : row,
      ),
    });
    assert.equal(fixedMissing.document, null);
    assert.ok(fixedMissing.issues.some((row) => row.code === 'FIXED_REQUIRES_REGRESSION'));
  });

  it('npm run check:skyrey-findings passes on the seeded document', () => {
    execFileSync('npm', ['run', 'check:skyrey-findings'], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  });

  it('npm run skyrey:audit-package CLI matches the builder digest', () => {
    const out = mkdtempSync(join(tmpdir(), 'skyrey-audit-cli-'));
    try {
      execFileSync('npm', ['run', 'skyrey:audit-package', '--', out], {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, GITHUB_SHA: 'deterministic-fixture' },
      });
      const manifest = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
      const rebuildDir = mkdtempSync(join(tmpdir(), 'skyrey-audit-rebuild-'));
      const expected = writeSkyreyAuditPackage({
        repoRoot: ROOT,
        outDir: rebuildDir,
        buildSbom: buildSkyreyCivicSbom,
        builtAtUtc: '2026-12-01T00:00:00.000Z',
        sourceCommit: 'deterministic-fixture',
      });
      assert.equal(manifest.packageDigest, expected.packageDigest);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});
