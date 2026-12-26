/**
 * P11.3 acceptance — SkyRey / CIP formal assurance.
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { assertTestimonyPostureFlagsMatchImplementation } from '../packages/civic-integrity/src/assurance/vault-flags-conformance.ts';
import {
  SKYREY_FORMAL_ASSURANCE_CAPABILITY,
  assertClaimStatusModelMatchesImplementation,
  buildSkyreyFormalAssuranceReport,
  loadSkyreyFormalModelRegistry,
  loadSkyreyInvariantRegistry,
  runAllSkyreyFormalModelChecks,
  runClaimStatusRandomWalk,
  runCivicDigestStabilityProperty,
  SKYREY_FORMAL_MODEL_IDS,
} from '../packages/civic-integrity/src/assurance/index.ts';
import { PUBLICATION_ENABLED } from '../packages/civic-integrity/src/measures/board/types.ts';

const ROOT = join(import.meta.dirname, '..');

describe('P11.3 — SkyRey formal assurance', () => {
  it('1. canonical artifacts and capability posture', () => {
    assert.equal(SKYREY_FORMAL_ASSURANCE_CAPABILITY.productionActivated, false);
    assert.equal(SKYREY_FORMAL_ASSURANCE_CAPABILITY.notWholeSystemVerification, true);
    assert.equal(SKYREY_FORMAL_ASSURANCE_CAPABILITY.claimLanguage, 'model checked within stated bounds');
    assert.equal(
      existsSync(join(ROOT, 'packages/civic-integrity/formal/registry/skyrey-invariant-registry.json')),
      true,
    );
    assert.equal(
      existsSync(join(ROOT, 'packages/civic-integrity/formal/registry/skyrey-formal-registry.json')),
      true,
    );
    assert.equal(existsSync(join(ROOT, 'docs/assurance/skyrey-formal-models.md')), true);
    assert.equal(existsSync(join(ROOT, 'packages/civic-integrity/src/assurance/cli.ts')), true);
    assert.equal(existsSync(join(ROOT, 'packages/sunrey-formal')), false);
    assert.equal(existsSync(join(ROOT, 'packages/formal-civic')), false);
  });

  it('2. invariant registry maps I1–I7', () => {
    const registry = loadSkyreyInvariantRegistry();
    assert.equal(registry.reference, 'P11.3');
    assert.equal(registry.invariants.length, 7);
    const cip = new Set(registry.invariants.map((row) => row.cipInvariant));
    for (const id of [
      'I1_NO_SCORE_LINKED_REWARDS',
      'I2_INSTITUTIONAL_SUBJECTS_ONLY',
      'I3_NO_PERSON_BALLOT_REWARD_LINK',
      'I4_NO_COMPOSITE_RANKINGS',
      'I5_AI_PROPOSES_GATE_DECIDES',
      'I6_APPEND_ONLY_REPRODUCIBLE',
      'I7_RIGHT_OF_REPLY',
    ]) {
      assert.equal(cip.has(id), true, id);
    }
  });

  it('3. formal models model-checked within stated bounds (smoke)', () => {
    const modelRegistry = loadSkyreyFormalModelRegistry();
    assert.equal(modelRegistry.models.length, SKYREY_FORMAL_MODEL_IDS.length);
    const checks = runAllSkyreyFormalModelChecks();
    assert.equal(checks.length, SKYREY_FORMAL_MODEL_IDS.length);
    assert.ok(checks.every((row) => row.result === 'VERIFIED_WITHIN_MODEL_BOUNDS'));
    assertClaimStatusModelMatchesImplementation();
    assertTestimonyPostureFlagsMatchImplementation();
    runClaimStatusRandomWalk(64, 0x1133n);
    runCivicDigestStabilityProperty(64, 0x1134n);
  });

  it('4. measures publication remains disabled (I4 posture)', () => {
    assert.equal(PUBLICATION_ENABLED, false);
  });

  it('5. formal assurance report qualification', () => {
    const report = buildSkyreyFormalAssuranceReport('1970-01-01T00:00:00Z');
    assert.equal(report.reference, 'P11.3');
    assert.equal(report.qualificationBlocked, false);
    assert.ok(report.modelResults.every((row) => row.result === 'VERIFIED_WITHIN_MODEL_BOUNDS'));
  });
});