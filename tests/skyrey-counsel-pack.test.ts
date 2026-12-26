import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, it } from 'node:test';

import { canonicalJson } from '../packages/evidence/src/vault.ts'; // evidence vault canonical JSON
import {
  buildCounselEvidencePack,
  COUNSEL_PACK_SCHEMA,
  defaultCounselPackRepoRoot,
} from '../packages/civic-integrity/src/assurance/counsel-pack.ts';

const ROOT = defaultCounselPackRepoRoot();

describe('P11.8 SkyRey counsel evidence pack', () => {
  it('builds a deterministic RESEARCH_REQUIRED pack with SkyRey capability posture', () => {
    const a = buildCounselEvidencePack({ repoRoot: ROOT });
    const b = buildCounselEvidencePack({ repoRoot: ROOT });
    assert.equal(a.schema, COUNSEL_PACK_SCHEMA);
    assert.equal(a.legalReviewState, 'RESEARCH_REQUIRED');
    assert.deepEqual(a, b);
    assert.ok(a.packDigest.length === 64);
    assert.ok(a.skyreyCapabilities.some((c) => c.id === 'skyrey-testimony-vault'));
    for (const cap of a.skyreyCapabilities) {
      assert.equal(cap.status, 'LICENSE_REQUIRED');
    }
    assert.equal(a.postureFlags.find((f) => f.name === 'PUBLICATION_ENABLED')?.expected, false);
    assert.equal(a.postureFlags.find((f) => f.name === 'TESTIMONY_VAULT_ENABLED')?.expected, false);
  });

  it('npm run skyrey:counsel-pack writes manifest matching the builder', () => {
    const out = mkdtempSync(join(tmpdir(), 'skyrey-counsel-'));
    try {
      execFileSync('npm', ['run', 'skyrey:counsel-pack', '--', out], {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const pack = JSON.parse(readFileSync(join(out, 'counsel-pack.json'), 'utf8'));
      const expected = buildCounselEvidencePack({ repoRoot: ROOT });
      assert.deepEqual(pack, expected);
      const manifest = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
      assert.equal(manifest.packDigest, expected.packDigest);
      assert.equal(canonicalJson(pack), `${canonicalJson(expected)}\n`.trimEnd());
      const packBytes = readFileSync(join(out, 'counsel-pack.json'));
      const fileSha256 = createHash('sha256').update(packBytes).digest('hex');
      assert.equal(manifest.artifacts[0].sha256, fileSha256);
      assert.notEqual(manifest.artifacts[0].sha256, expected.packDigest);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});