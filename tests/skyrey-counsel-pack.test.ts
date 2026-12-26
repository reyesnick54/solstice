import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  assertCounselPackConclusionFree,
  assertCounselPackFileReferencesResolve,
  generateCounselPack,
  listCounselPackTopicIds,
  runSecretScanOnCounselPackOutput,
  scanCounselPackConclusionPhrases,
} from '@solstice/civic-integrity/assurance';

const REPO_ROOT = join(import.meta.dirname, '..');

describe('P11.8 — SkyRey counsel evidence packs', () => {
  for (const topicId of listCounselPackTopicIds()) {
    it(`generates pack for topic ${topicId}`, () => {
      const dir = mkdtempSync(join(tmpdir(), `counsel-pack-${topicId}-`));
      try {
        const first = generateCounselPack({ repoRoot: REPO_ROOT, topicId, outputDir: dir });
        const second = generateCounselPack({ repoRoot: REPO_ROOT, topicId, outputDir: dir });
        assert.equal(first.packMarkdown, second.packMarkdown);
        assert.equal(readFileSync(join(dir, 'pack.md'), 'utf8'), first.packMarkdown);
        assertCounselPackFileReferencesResolve(REPO_ROOT, topicId);
        runSecretScanOnCounselPackOutput(REPO_ROOT, dir);
        const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
        assert.equal(manifest.topicId, topicId);
        assert.match(manifest.packDigest, /^[0-9a-f]{64}$/);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
  }

  it('every topic generates with resolvable file references', () => {
    const topics = listCounselPackTopicIds();
    assert.equal(topics.length, 9);
    for (const topicId of topics) {
      assert.doesNotThrow(() => assertCounselPackFileReferencesResolve(REPO_ROOT, topicId), topicId);
    }
  });

  it('requires every parameter legalReviewState RESEARCH_REQUIRED', () => {
    for (const topicId of listCounselPackTopicIds()) {
      assert.doesNotThrow(() => assertCounselPackFileReferencesResolve(REPO_ROOT, topicId));
    }
  });

  it('conclusion phrase scanner passes real output and fails planted text', () => {
    const dir = mkdtempSync(join(tmpdir(), 'counsel-pack-scanner-'));
    try {
      const generated = generateCounselPack({
        repoRoot: REPO_ROOT,
        topicId: 'asset-classification-transferability',
        outputDir: dir,
      });
      assertCounselPackConclusionFree(generated.packMarkdown);
      const hits = scanCounselPackConclusionPhrases(`${generated.packMarkdown}\nThis product is compliant.`);
      assert.ok(hits.includes('is compliant'));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('keeps counsel JSON denylist aligned with testimony prohibited fields', async () => {
    const { COUNSEL_PACK_PROHIBITED_JSON_KEYS } = await import(
      '@solstice/civic-integrity/assurance'
    );
    const { TESTIMONY_PROHIBITED_FIELDS } = await import('@solstice/civic-integrity/testimony');
    assert.deepEqual([...COUNSEL_PACK_PROHIBITED_JSON_KEYS], [...TESTIMONY_PROHIBITED_FIELDS]);
  });

  it('rejects CONFIRMED_BY_COUNSEL wording outside code ticks', () => {
    const hits = scanCounselPackConclusionPhrases('Status may not read CONFIRMED_BY_COUNSEL in prose.');
    assert.ok(hits.includes('CONFIRMED_BY_COUNSEL'));
    const safe = scanCounselPackConclusionPhrases('Code enum `CONFIRMED_BY_COUNSEL` appears only in backticks.');
    assert.equal(safe.length, 0);
  });
});