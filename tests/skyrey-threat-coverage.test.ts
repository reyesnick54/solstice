/**
 * P11.1 — SkyRey threat register and executable coverage gate.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  CIP_INVARIANT_IDS,
} from '../packages/civic-integrity/src/invariants.ts';
import {
  SKYREY_CIP_SYSTEM_THREAT_MODEL_REL,
  SKYREY_TESTIMONY_THREAT_MODEL_REL,
  SKYREY_THREAT_COVERAGE_VERSION,
  buildSkyReyThreatCoverageRegistry,
  listSkyReyThreatCoverageMissingEvidence,
} from '../packages/civic-integrity/src/assurance/index.ts';

const ROOT = join(import.meta.dirname, '..');

describe('P11.1 SkyRey threat coverage', () => {
  it('registers catalog version and canonical threat-model documents', () => {
    assert.equal(SKYREY_THREAT_COVERAGE_VERSION, 'skyrey.threat_coverage.v1');
    assert.equal(listSkyReyThreatCoverageMissingEvidence(ROOT).length, 0);
    const systemMd = readFileSync(join(ROOT, SKYREY_CIP_SYSTEM_THREAT_MODEL_REL), 'utf8');
    assert.match(systemMd, /RESEARCH_REQUIRED/);
    assert.doesNotMatch(systemMd, /legalReviewState:\s*CONFIRMED_BY_COUNSEL/);
    const testimonyMd = readFileSync(join(ROOT, SKYREY_TESTIMONY_THREAT_MODEL_REL), 'utf8');
    for (let i = 1; i <= 10; i += 1) {
      assert.match(testimonyMd, new RegExp(`wave10-threat-t${i}-`));
    }
  });

  it('maps every CIP invariant to at least one verification artefact', () => {
    const registry = buildSkyReyThreatCoverageRegistry();
    assert.ok(registry.length >= CIP_INVARIANT_IDS.length + 10);
    for (const invariantId of CIP_INVARIANT_IDS) {
      const row = registry.find((r) => r.relatedInvariant === invariantId && r.category === 'CIP_INVARIANT');
      assert.ok(row, `missing registry row for ${invariantId}`);
      assert.ok(row.controls.length > 0);
      assert.ok(row.verificationEvidence.length > 0);
    }
  });

  it('requires controls and on-disk evidence for every registered threat', () => {
    const missing = listSkyReyThreatCoverageMissingEvidence(ROOT);
    assert.deepEqual(missing, []);
    for (const row of buildSkyReyThreatCoverageRegistry()) {
      assert.ok(row.threatId.length > 0);
      assert.ok(row.title.length > 0);
      assert.ok(row.controls.length > 0, row.threatId);
      assert.ok(row.verificationEvidence.length > 0, row.threatId);
    }
  });

  it('names testimony compulsion tests TV-T1 through TV-T10', () => {
    const registry = buildSkyReyThreatCoverageRegistry();
    for (let i = 1; i <= 10; i += 1) {
      const row = registry.find((r) => r.threatId === `TV-T${i}`);
      assert.ok(row);
      assert.match(row.verificationEvidence[0]!, /wave10-threat-t\d+-/);
    }
  });
});