import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { lintSkyReyCipBoundary, lintSkyReyCipSource } from './skyrey-constitution.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SkyRey / Civic Integrity Protocol constitution guards', () => {
  it('passes on the real repository tree', () => {
    assert.deepEqual(lintSkyReyCipBoundary(REPO_ROOT), []);
  });

  it('CIP I1 score-blindness rejects civic measures import', () => {
    const rel = 'packages/sunrey-exchange/src/product/settlement.ts';
    const source = "import { x } from '../../civic-integrity/src/measures/index.ts';\n";
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((r) => r.rule === 'cip-i1-score-blindness-import');
    assert.ok(hit, 'expected cip-i1-score-blindness-import');
    assert.match(hit!.message, /I1/);
  });

  it('CIP I1 rejects measures import on SkyRey emission module (fixture file)', () => {
    const rel = 'packages/sunrey-chain/src/skyrey/emission/bad-import.ts';
    const source = readFileSync(
      join(REPO_ROOT, 'tools/architectural-linter/fixtures/skyrey-i1/bad-measures-import.source.txt'),
      'utf8',
    );
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((r) => r.rule === 'cip-i1-score-blindness-import');
    assert.ok(hit);
    assert.match(hit!.message, /I1/);
  });

  it('CIP I1 rejects civic score identifiers on emission modules (fixture)', () => {
    const rel = 'packages/sunrey-chain/src/skyrey/emission/bad-identifier.ts';
    const source = readFileSync(
      join(REPO_ROOT, 'tools/architectural-linter/fixtures/skyrey-i1/bad-identifier-emission.ts'),
      'utf8',
    );
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find(
      (r) => r.rule === 'cip-i1-score-blindness-identifier',
    );
    assert.ok(hit);
    assert.match(hit!.message, /I1/);
  });

  it('CIP I3 verification module rejects identity fields beside pseudonym types (fixture)', () => {
    const rel = 'packages/civic-integrity/src/verification/bad-i3-identity-field.fixture.ts';
    const source = `export type BadVerifierRow = Readonly<{
  readonly walletAddress: string;
  readonly ballot: string;
}>;
`;
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find(
      (r) => r.rule === 'cip-i3-verification-identity-field',
    );
    assert.ok(hit);
    assert.match(hit!.message, /I3/);
  });

  it('WISE paths reject localeCompare for epoch ordering (fixture)', () => {
    const rel = 'packages/sunrey-chain/src/native-assets/bad-locale.ts';
    const source = readFileSync(
      join(REPO_ROOT, 'tools/architectural-linter/fixtures/skyrey-i1/bad-locale-compare-wise.ts'),
      'utf8',
    );
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find(
      (r) => r.rule === 'skyrey-wise-deterministic-sort',
    );
    assert.ok(hit);
  });

  it('CIP I1 rejects measures import in native-assets Rust (inline fixture)', () => {
    const rel = 'packages/sunrey-chain/rust/crates/native-assets/src/emission/bad.rs';
    const source = 'use packages::civic_integrity::measures::LensOutput;\n';
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((r) => r.rule === 'cip-i1-score-blindness-import');
    assert.ok(hit);
    assert.match(hit!.message, /I1/);
  });

  it('CIP I1 rejects measures import in sunrey-exchange (fixture file)', () => {
    const rel = 'packages/sunrey-exchange/src/skyrey/bad-measures-import.ts';
    const source = readFileSync(
      join(REPO_ROOT, 'tools/architectural-linter/fixtures/skyrey-i1/bad-exchange-measures-import.source.txt'),
      'utf8',
    );
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((r) => r.rule === 'cip-i1-score-blindness-import');
    assert.ok(hit);
    assert.match(hit!.message, /I1/);
  });

  it('CIP I1 rejects measures import in custody (inline fixture)', () => {
    const rel = 'packages/custody/src/skyrey/bad-import.ts';
    const source = "import { x } from '@solstice/civic-integrity/measures';\n";
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((r) => r.rule === 'cip-i1-score-blindness-import');
    assert.ok(hit);
    assert.match(hit!.message, /I1/);
  });

  it('CIP I1 rejects measures import via civic-integrity package path (reward fixture)', () => {
    const rel = 'packages/civic-integrity/src/reward/bad-measures.ts';
    const source = readFileSync(
      join(REPO_ROOT, 'tools/architectural-linter/fixtures/skyrey-i1/bad-reward-measures-package-import.source.txt'),
      'utf8',
    );
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((r) => r.rule === 'cip-i1-score-blindness-import');
    assert.ok(hit);
    assert.match(hit!.message, /I1/);
  });

  it('CIP I1 rejects measures import in execution Rust (fixture file)', () => {
    const rel = 'packages/sunrey-chain/rust/crates/execution/src/bad-skyrey-import.rs';
    const source = readFileSync(
      join(REPO_ROOT, 'tools/architectural-linter/fixtures/skyrey-i1/bad-measures-import-execution.source.txt'),
      'utf8',
    );
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((r) => r.rule === 'cip-i1-score-blindness-import');
    assert.ok(hit);
    assert.match(hit!.message, /I1/);
  });

  it('CIP I1 instruments reject civic score fields on listings', () => {
    const rel = 'packages/sunrey-exchange/src/consumer/listing-types.ts';
    const source = 'export type Bad = { readonly countryScore: number };\n';
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find(
      (r) => r.rule === 'cip-i1-score-blindness-instrument-field',
    );
    assert.ok(hit);
  });

  it('CIP I2 rejects denylisted political fields', () => {
    const rel = 'packages/civic-integrity/src/graph/evil.ts';
    const source = 'export type Evil = { readonly politicalOpinion: string };\n';
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((r) => r.rule === 'cip-i2-political-field-denylist');
    assert.ok(hit);
  });

  it('CIP I3 rejects joint identity and ballot fields', () => {
    const rel = 'packages/civic-integrity/src/graph/bad-link.ts';
    const source = 'export type Bad = { readonly actorId: string; readonly ballotId: string };\n';
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find(
      (r) => r.rule === 'cip-i3-identity-ballot-unlinkability',
    );
    assert.ok(hit);
  });

  it('CIP I5 rejects GateDecision outside gate/', () => {
    const rel = 'packages/civic-integrity/src/claim-engine/bypass.ts';
    const source = 'export function GateDecision() { return {}; }\n';
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((r) => r.rule === 'cip-i5-gate-decision-constructor');
    assert.ok(hit);
  });

  it('CIP I5 rejects issueGateDecision outside gate/', () => {
    const rel = 'packages/civic-integrity/src/claim-engine/bypass.ts';
    const source = 'export function issueGateDecision() { return {}; }\n';
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((r) => r.rule === 'cip-i5-gate-decision-constructor');
    assert.ok(hit);
  });

  it('CIP I5 rejects claim-engine importing gate', () => {
    const rel = 'packages/civic-integrity/src/claim-engine/bypass.ts';
    const source = "import { GateDecision } from '../gate/index.ts';\nexport const x = GateDecision;\n";
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((r) => r.rule === 'cip-i5-claim-engine-gate-import');
    assert.ok(hit);
  });

  it('CIP I5 rejects direct claim.status assignment in claim-engine', () => {
    const rel = 'packages/civic-integrity/src/claim-engine/bypass.ts';
    const source = 'export function mutate(claim: { status: string }) { claim.status = "CORROBORATED"; }\n';
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find(
      (r) => r.rule === 'cip-i5-claim-engine-status-mutation',
    );
    assert.ok(hit);
  });

  it('CIP I6 rejects floats in reward paths', () => {
    const rel = 'packages/civic-integrity/src/reward/bad.ts';
    const source = 'export const fee = 1.5;\n';
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((r) => r.rule === 'cip-i6-no-float-or-random');
    assert.ok(hit);
  });

  it('CIP ADR-0053 rejects reserved workspace roots', () => {
    const dir = mkdtempSync(join(tmpdir(), 'solstice-cip-reserved-'));
    mkdirSync(join(dir, 'packages/civic-integrity/src/graph'), { recursive: true });
    mkdirSync(join(dir, 'docs/architecture'), { recursive: true });
    writeFileSync(join(dir, 'packages/civic-integrity/src/graph/denylist.ts'), readFileSync(join(REPO_ROOT, DENYLIST), 'utf8'));
    writeFileSync(join(dir, 'docs/architecture/ADR-0053-skyrey-civic-integrity-protocol.md'), '# adr\n');
    mkdirSync(join(dir, 'packages/skyrey-coin'), { recursive: true });
    writeFileSync(join(dir, 'packages/skyrey-coin/index.ts'), 'export {};\n');
    const hit = lintSkyReyCipBoundary(dir).find((r) => r.rule === 'cip-adr-0053-reserved-path');
    rmSync(dir, { recursive: true, force: true });
    assert.ok(hit);
  });

  it('CIP rejects native asset count caps', () => {
    const rel = 'packages/sunrey-chain/src/native-assets/registry.ts';
    const source = 'export const MAX_NATIVE_ASSETS = 2;\n';
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((r) => r.rule === 'cip-no-native-asset-count-cap');
    assert.ok(hit);
  });

  it('P10 testimony rules reject negative fixtures', () => {
    const p10 = join(REPO_ROOT, 'tools/architectural-linter/fixtures/skyrey-p10');
    const measuresBad = readFileSync(join(p10, 'bad-measures-import.source.txt'), 'utf8');
    assert.ok(
      lintSkyReyCipSource('packages/civic-integrity/src/testimony/bad-measures.ts', measuresBad, REPO_ROOT).some(
        (r) => r.rule === 'p10-testimony-score-money-blind-import',
      ),
    );
    const plaintextBad = readFileSync(join(p10, 'bad-plaintext-import.source.txt'), 'utf8');
    assert.ok(
      lintSkyReyCipSource('packages/civic-integrity/src/claim-engine/bad-plaintext.ts', plaintextBad, REPO_ROOT).some(
        (r) => r.rule === 'p10-testimony-plaintext-import',
      ),
    );
    const fieldBad = readFileSync(join(p10, 'bad-prohibited-field.source.txt'), 'utf8');
    assert.ok(
      lintSkyReyCipSource('packages/civic-integrity/src/testimony/bad-field.ts', fieldBad, REPO_ROOT).some(
        (r) => r.rule === 'p10-testimony-prohibited-field',
      ),
    );
    const randomBad = readFileSync(join(p10, 'bad-deterministic-random.source.txt'), 'utf8');
    assert.ok(
      lintSkyReyCipSource('packages/civic-integrity/src/testimony/bad-random.ts', randomBad, REPO_ROOT).some(
        (r) => r.rule === 'p10-deterministic-random-fixture-only',
      ),
    );
  });

  it('registers SkyRey guards in lint:architecture', () => {
    const cliSource = readFileSync(join(REPO_ROOT, 'tools/architectural-linter/src/cli.ts'), 'utf8');
    assert.match(cliSource, /lintSkyReyCipBoundary/);
    const result = spawnSync('npm', ['run', 'lint:architecture'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      shell: true,
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
  });
});

const DENYLIST = 'packages/civic-integrity/src/graph/denylist.ts';