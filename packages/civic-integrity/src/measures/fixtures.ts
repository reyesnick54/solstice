import { ONE, q } from '../verification/fixed.ts';
import type { ApproveEvidenceWeightsPayload } from './board.ts';

/** Testnet fixture weights (Q32): 1.00, 0.70, 0.30, 0.00. */
export function fixtureEvidenceWeightsPayload(): ApproveEvidenceWeightsPayload {
  return Object.freeze({
    weightsId: 'fixture.testnet.v1',
    version: '1',
    weights: Object.freeze({
      CORROBORATED: ONE,
      SOURCE_ATTESTED: q(7n, 10n),
      SCHEMA_VALID: q(3n, 10n),
      HELD: 0n,
    }),
  });
}