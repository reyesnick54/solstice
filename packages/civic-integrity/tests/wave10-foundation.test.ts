import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { TESTIMONY_VAULT_ENABLED, parseMonthBucket } from '../src/testimony/types.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(HERE, '../../..');

describe('Wave 10 P10.1 foundation', () => {
  it('TESTIMONY_VAULT_ENABLED is false and capability is LICENSE_REQUIRED', () => {
    assert.equal(TESTIMONY_VAULT_ENABLED, false);
    const liveTs = readFileSync(join(REPO_ROOT, 'packages/config/src/live-capabilities.ts'), 'utf8');
    assert.match(liveTs, /id: 'skyrey-testimony-vault'/);
    assert.match(liveTs, /Threshold testimony vault/);
    assert.match(liveTs, /status: 'LICENSE_REQUIRED'/);
  });

  it('ADR-0058 is registered', () => {
    const gov = readFileSync(join(REPO_ROOT, 'packages/config/src/adr-governance.ts'), 'utf8');
    assert.match(gov, /0058/);
    assert.match(gov, /ADR-0058-skyrey-threshold-testimony-vault.md/);
    const adr = readFileSync(
      join(REPO_ROOT, 'docs/architecture/adr/ADR-0058-skyrey-threshold-testimony-vault.md'),
      'utf8',
    );
    assert.match(adr, /RESEARCH_REQUIRED/);
  });

  it('threat model names T1–T10 with controls and test files', () => {
    const md = readFileSync(
      join(REPO_ROOT, 'docs/architecture/threat-models/SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md'),
      'utf8',
    );
    for (let t = 1; t <= 10; t += 1) {
      assert.match(md, new RegExp(`\\*\\*T${t}\\*\\*`));
      assert.match(md, /\.test\.ts`/);
    }
  });

  it('P10 linter negative fixtures are registered in skyrey-constitution tests', () => {
    const linterTests = readFileSync(
      join(REPO_ROOT, 'tools/architectural-linter/src/skyrey-constitution.test.ts'),
      'utf8',
    );
    assert.match(linterTests, /P10 testimony rules reject negative fixtures/);
    assert.match(linterTests, /skyrey-p10/);
  });

  it('MonthBucket rejects finer than month', () => {
    assert.equal(typeof parseMonthBucket('2026-01'), 'string');
    assert.equal('code' in parseMonthBucket('2026-01-15'), true);
    assert.equal('code' in parseMonthBucket('2026-13'), true);
  });
});