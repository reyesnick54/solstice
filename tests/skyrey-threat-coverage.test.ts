import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  checkSkyreyThreatCoverage,
  loadThreatRegister,
  THREAT_REGISTER_REL,
} from '../scripts/check-skyrey-threat-coverage.mjs';

const ROOT = join(import.meta.dirname, '..');

function fixtureTree(register: unknown): string {
  const dir = mkdtempSync(join(tmpdir(), 'skyrey-threat-fixture-'));
  for (const rel of ['docs', 'packages', 'tools', 'tests'] as const) {
    cpSync(join(ROOT, rel), join(dir, rel), { recursive: true });
  }
  writeFileSync(join(dir, THREAT_REGISTER_REL), `${JSON.stringify(register, null, 2)}\n`);
  return dir;
}

describe('SkyRey threat register coverage', () => {
  it('production register passes check:skyrey-threats', () => {
    const { findings } = checkSkyreyThreatCoverage(ROOT);
    assert.deepEqual(findings, []);
  });

  it('fails when a referenced test file is missing', () => {
    const reg = loadThreatRegister(ROOT);
    const broken = {
      ...reg,
      threats: reg.threats.map((row) =>
        row.threatId === 'SKY-L0-001'
          ? {
              ...row,
              tests: [{ file: 'packages/civic-integrity/tests/__missing__.test.ts', name: 'nope' }],
            }
          : row,
      ),
    };
    const { findings } = checkSkyreyThreatCoverage(fixtureTree(broken));
    assert.ok(findings.some((f) => f.includes('__missing__.test.ts')));
  });

  it('fails when a test title does not match exactly', () => {
    const reg = loadThreatRegister(ROOT);
    const broken = {
      ...reg,
      threats: reg.threats.map((row) =>
        row.threatId === 'SKY-L0-001' && row.tests[0]
          ? { ...row, tests: [{ ...row.tests[0], name: 'wrong title' }] }
          : row,
      ),
    };
    const { findings } = checkSkyreyThreatCoverage(fixtureTree(broken));
    assert.ok(findings.some((f) => f.includes('wrong title')));
  });

  it('fails when a control symbol is missing from its file', () => {
    const reg = loadThreatRegister(ROOT);
    const broken = {
      ...reg,
      threats: reg.threats.map((row) =>
        row.threatId === 'SKY-L0-001' && row.controls[0]
          ? {
              ...row,
              controls: [{ file: row.controls[0].file, symbol: '__NoSuchExport__' }],
            }
          : row,
      ),
    };
    const { findings } = checkSkyreyThreatCoverage(fixtureTree(broken));
    assert.ok(findings.some((f) => f.includes('__NoSuchExport__')));
  });

  it('fails when a layer has fewer than four threats', () => {
    const reg = loadThreatRegister(ROOT);
    const trimmed = {
      ...reg,
      threats: reg.threats.filter((row) => !['SKY-L0-001', 'SKY-L0-002', 'SKY-L0-003'].includes(row.threatId)),
    };
    const { findings } = checkSkyreyThreatCoverage(fixtureTree(trimmed));
    assert.ok(findings.some((f) => f.includes('layer L0: needs at least 4 threats')));
  });

  it('fails when an invariant has no COVERED threat', () => {
    const reg = loadThreatRegister(ROOT);
    const stripped = {
      ...reg,
      threats: reg.threats.map((row) => ({
        ...row,
        invariantsTouched: (row.invariantsTouched ?? []).filter((i) => i !== 'I7'),
      })),
    };
    const { findings } = checkSkyreyThreatCoverage(fixtureTree(stripped));
    assert.ok(findings.some((f) => f.includes('invariant I7')));
  });
});