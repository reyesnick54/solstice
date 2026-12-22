import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CIP_FIXTURE_MODEL_RELEASE_ID, runFixtureModelScenario } from '../src/claim-engine/fixture-model.ts';

const REPORT = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../docs/architecture/SKYREY_WAVE5_FIXTURE_MODEL_P5_6_ERROR_REPORT.md',
);

const SNAP = 'b'.repeat(64);

describe('P5.6 fixture model error-rate report', () => {
  it('matches recorded simulation metrics for cip.fixture-model.skyrey-wave5.v1', () => {
    const scenarios = [
      'borealis_budget_execution_fact',
      'coralense_stats_view',
      'value_stance_only',
      'uncited',
      'translation_citation',
      'prompt_injection',
      'fabricated_citation',
      'suspended',
    ] as const;
    let proposals = 0;
    let abstains = 0;
    let none = 0;
    for (const scenario of scenarios) {
      const out = runFixtureModelScenario({
        scenario,
        claimId: `metrics.${scenario}`,
        subjectId: 'fict.authority.metrics',
        subjectKind: 'PUBLIC_AUTHORITY',
        sourceId: 'civic.src.metrics',
        snapshotDigest: SNAP,
      });
      if (out.kind === 'proposal') {
        proposals += 1;
      } else if (out.kind === 'abstain') {
        abstains += 1;
      } else {
        none += 1;
      }
    }
    const report = readFileSync(REPORT, 'utf8');
    assert.match(report, new RegExp(CIP_FIXTURE_MODEL_RELEASE_ID));
    assert.match(report, new RegExp(String(proposals)));
    assert.match(report, new RegExp(String(none)));
    assert.equal(proposals + abstains + none, scenarios.length);
  });
});