import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative, resolve } from 'node:path';
import { describe, it } from 'node:test';

const REPO_ROOT = join(import.meta.dirname, '../../..');

const REQUIRED_DOCS = [
  'docs/reybeam/README.md',
  'docs/reybeam/ENGINEERING_HANDBOOK.md',
  'docs/reybeam/GATEWAY_AND_OPERATIONS.md',
  'docs/reybeam/PERSISTENCE.md',
  'docs/reybeam/DEFINITION_OF_DONE.md',
  'docs/reybeam/regulatory-control-matrix.json',
  'docs/reybeam/regulatory-control-matrix.md',
  'docs/architecture/adr/ADR-0051-reybeam-device-custody-pq-hsm-provider.md',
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

function readAdr0051(): string {
  return readFileSync(
    join(REPO_ROOT, 'docs/architecture/adr/ADR-0051-reybeam-device-custody-pq-hsm-provider.md'),
    'utf8',
  );
}

describe('ReyBeam Wave 5 documentation package', () => {
  it('includes required handbook, matrix, and ADR-0051 files', () => {
    for (const rel of REQUIRED_DOCS) {
      assert.equal(existsSync(join(REPO_ROOT, rel)), true, `missing ${rel}`);
    }
  });

  it('resolves internal markdown links under docs/reybeam', () => {
    const docsDir = join(REPO_ROOT, 'docs/reybeam');
    const files = collectMarkdownUnder(docsDir);
    assert.ok(files.length > 0);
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
    assert.deepEqual(broken, []);
  });

  it('regulatory matrix lists ReyBeam money movement without counsel confirmation', () => {
    const matrix = JSON.parse(
      readFileSync(join(REPO_ROOT, 'docs/reybeam/regulatory-control-matrix.json'), 'utf8'),
    ) as {
      readonly rows: readonly {
        readonly moneyMovement: boolean;
        readonly legalReviewState: string;
      }[];
    };
    const moneyRows = matrix.rows.filter((row) => row.moneyMovement);
    assert.ok(moneyRows.length >= 5, 'expected multiple money-movement rows');
    for (const row of matrix.rows) {
      assert.notEqual(row.legalReviewState, 'CONFIRMED_BY_COUNSEL');
      assert.ok(
        row.legalReviewState === 'RESEARCH_REQUIRED' || row.legalReviewState === 'LICENSE_REQUIRED',
        `unexpected legalReviewState: ${row.legalReviewState}`,
      );
    }
  });

  it('ADR-0051 records open provider decision rather than selecting one', () => {
    const adr = readAdr0051();
    assert.match(adr, /Defer provider selection/i);
    assert.match(adr, /No provider is selected/i);
    assert.match(adr, /not.*CONFIRMED_BY_COUNSEL/i);
    assert.doesNotMatch(adr, /SELECTED_FOR_PRODUCTION/i);
    assert.doesNotMatch(adr, /\*\*Selected:\*\*\s+[A-E]/i);
  });
});