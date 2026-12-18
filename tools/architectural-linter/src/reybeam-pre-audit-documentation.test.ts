import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative, resolve } from 'node:path';
import { describe, it } from 'node:test';

const REPO_ROOT = join(import.meta.dirname, '../../..');
const NODE_TEST_FLAGS = Object.freeze([
  '--experimental-strip-types',
  '--disable-warning=ExperimentalWarning',
  '--test',
  '--test-reporter=spec',
]);

const PRE_AUDIT_DOCS = [
  'docs/regulatory/REYBEAM_PRE_AUDIT_SECURITY_CHECKLIST.md',
  'docs/regulatory/REYBEAM_AUDITOR_HANDOFF.md',
  'docs/reybeam/H6_COVERAGE_REPORT.md',
] as const;

const MARKDOWN_LINK_RE = /\[[^\]]+\]\(([^)]+)\)/g;

function collectMarkdownUnder(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) {
    return out;
  }
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      collectMarkdownUnder(full, out);
    } else if (entry.endsWith('.md')) {
      out.push(full);
    }
  }
  return out;
}

function resolveMarkdownLink(fromFile: string, target: string): string | null {
  const trimmed = target.trim();
  if (!trimmed || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return null;
  }
  if (trimmed.startsWith('#')) {
    return null;
  }
  const withoutAnchor = trimmed.split('#')[0]!;
  if (!withoutAnchor) {
    return null;
  }
  const base = dirname(fromFile);
  return normalize(resolve(base, withoutAnchor));
}

function brokenLinksInFiles(files: readonly string[]): string[] {
  const broken: string[] = [];
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(MARKDOWN_LINK_RE)) {
      const href = match[1];
      if (!href) {
        continue;
      }
      const resolved = resolveMarkdownLink(file, href);
      if (resolved === null) {
        continue;
      }
      if (!existsSync(resolved)) {
        broken.push(`${relative(REPO_ROOT, file)} -> ${href}`);
      }
    }
  }
  return broken;
}

describe('ReyBeam pre-audit documentation package', () => {
  it('includes checklist, handoff, and H6 coverage report', () => {
    for (const rel of PRE_AUDIT_DOCS) {
      assert.equal(existsSync(join(REPO_ROOT, rel)), true, `missing ${rel}`);
    }
  });

  it('resolves internal markdown links in pre-audit and reybeam docs', () => {
    const files = [
      ...collectMarkdownUnder(join(REPO_ROOT, 'docs/regulatory')),
      ...collectMarkdownUnder(join(REPO_ROOT, 'docs/reybeam')),
    ];
    assert.ok(files.length > 0);
    assert.deepEqual(brokenLinksInFiles(files), []);
  });

  it('confirms Wave 5 master release gate suite is green', () => {
    const rel = 'packages/reybeam/tests/master-release-gate.test.ts';
    const result = spawnSync(
      process.execPath,
      [...NODE_TEST_FLAGS, rel],
      { cwd: REPO_ROOT, encoding: 'utf8' },
    );
    assert.equal(
      result.status,
      0,
      `master release gate tests failed:\n${result.stderr}\n${result.stdout}`,
    );
  });
});