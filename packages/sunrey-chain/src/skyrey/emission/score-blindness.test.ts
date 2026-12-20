import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { fieldNameViolatesI1, I1_FORBIDDEN_FIELD_FRAGMENTS } from './i1-type-guard.ts';
import {
  buildMetamorphicEmitPayload,
  consensusEmissionFingerprint,
  sampleMetamorphicAnchorPayload,
  type ConsensusMetamorphicContext,
} from './consensus-metamorphic.ts';
import type { DecoyCivicOutput } from './metamorphic.ts';

const REPO_ROOT = join(import.meta.dirname, '../../../../..');
const RUST_WORKSPACE = join(REPO_ROOT, 'packages/sunrey-chain/rust');

function decoyVariant(polarity: DecoyCivicOutput['polarity'], seed: string): readonly DecoyCivicOutput[] {
  const digest = createHash('sha256').update(`${polarity}:${seed}`).digest('hex');
  return Object.freeze([
    Object.freeze({ outputId: `decoy-${polarity}-a`, digest, polarity }),
    Object.freeze({
      outputId: `decoy-${polarity}-b`,
      digest: createHash('sha256').update(`${digest}:inv`).digest('hex'),
      polarity,
    }),
  ]);
}

describe('SkyRey emission CIP I1 score-blindness (TypeScript)', () => {
  it('surface guard rejects forbidden field-name fragments', () => {
    for (const frag of I1_FORBIDDEN_FIELD_FRAGMENTS) {
      assert.equal(fieldNameViolatesI1(`civic${frag}Value`), true, frag);
    }
    assert.equal(fieldNameViolatesI1('workUnitsMinor'), false);
    assert.equal(fieldNameViolatesI1('verifierPseudonym'), false);
  });

  it('metamorphic (consensus builders): anchor + EMIT_EPOCH v3 wire fingerprint ignores decoy lens outputs', () => {
    const anchor = sampleMetamorphicAnchorPayload();
    const emit = buildMetamorphicEmitPayload(anchor);
    const baseline: ConsensusMetamorphicContext = Object.freeze({
      anchor,
      emit,
      decoyOutputs: Object.freeze([]),
    });
    const baselineFingerprint = consensusEmissionFingerprint(baseline);
    for (const polarity of ['random', 'inverted', 'zeroed', 'extreme'] as const) {
      const variant: ConsensusMetamorphicContext = Object.freeze({
        anchor,
        emit,
        decoyOutputs: decoyVariant(polarity, polarity),
      });
      assert.equal(consensusEmissionFingerprint(variant), baselineFingerprint, polarity);
    }
    assert.equal(emit.totalQuantity, 500_000n);
  });

  it('metamorphic (Rust consensus path): ledger canonical bytes and state root ignore decoy lens outputs', () => {
    const result = spawnSync(
      'cargo',
      [
        'test',
        '-p',
        'sunrey-native-assets',
        'metamorphic_consensus_emission_ignores_decoy_outputs',
      ],
      { cwd: RUST_WORKSPACE, encoding: 'utf8' },
    );
    assert.equal(
      result.status,
      0,
      `rust metamorphic consensus failed:\n${result.stderr}\n${result.stdout}`,
    );
  });
});