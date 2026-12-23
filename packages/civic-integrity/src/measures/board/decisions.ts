import type { UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../../codec/hash.ts';
import type { LensSpecV1 } from '../lens/spec.ts';

export const CIP_BOARD_DECISION_SCHEMA = 'cip.board.decision.v1' as const;

export const BOARD_DECISION_KINDS = [
  'APPROVE_LENS_VERSION',
  'APPROVE_EVIDENCE_WEIGHTS',
] as const;

export type BoardDecisionKind = (typeof BOARD_DECISION_KINDS)[number];

/** Evidence states for commitment observations (L4 read model). */
export const COMMITMENT_EVIDENCE_STATES = [
  'CORROBORATED',
  'SOURCE_ATTESTED',
  'SCHEMA_VALID',
  'HELD',
] as const;

export type CommitmentEvidenceState = (typeof COMMITMENT_EVIDENCE_STATES)[number];

/** Q32.32 weights; no literals in evaluation paths except fixtures/tests. */
export type ApproveEvidenceWeightsPayloadV1 = Readonly<{
  readonly weightsQ32: Readonly<Record<CommitmentEvidenceState, bigint>>;
}>;

export type ApproveLensVersionPayloadV1 = Readonly<{
  readonly lensSpec: LensSpecV1;
}>;

type BoardDecisionCoreV1 = Readonly<{
  readonly schema: typeof CIP_BOARD_DECISION_SCHEMA;
  readonly decisionId: string;
  readonly effectiveAt: UtcInstant;
  readonly recordedAt: UtcInstant;
  readonly approvers: readonly string[];
  readonly prevDecisionDigest: string;
  readonly digest: string;
}>;

export type BoardDecisionV1 =
  | (BoardDecisionCoreV1 & {
      readonly kind: 'APPROVE_LENS_VERSION';
      readonly payload: ApproveLensVersionPayloadV1;
    })
  | (BoardDecisionCoreV1 & {
      readonly kind: 'APPROVE_EVIDENCE_WEIGHTS';
      readonly payload: ApproveEvidenceWeightsPayloadV1;
    });

export type BoardDecisionPayloadV1 = Pick<BoardDecisionV1, 'kind' | 'payload'>;

export type BoardDecisionDigestInput =
  | Omit<Extract<BoardDecisionV1, { kind: 'APPROVE_LENS_VERSION' }>, 'digest' | 'schema'>
  | Omit<Extract<BoardDecisionV1, { kind: 'APPROVE_EVIDENCE_WEIGHTS' }>, 'digest' | 'schema'>;

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function boardDecisionDigest(body: BoardDecisionDigestInput): string {
  const base: Record<string, unknown> = {
    schema: CIP_BOARD_DECISION_SCHEMA,
    decisionId: body.decisionId,
    kind: body.kind,
    effectiveAt: body.effectiveAt,
    recordedAt: body.recordedAt,
    approvers: [...body.approvers].sort(compareCodeUnits),
    prevDecisionDigest: body.prevDecisionDigest,
  };
  if (body.kind === 'APPROVE_LENS_VERSION') {
    base.lensSpecDigest = body.payload.lensSpec.digest;
  } else {
    const w = body.payload.weightsQ32;
    base.weightsQ32 = Object.freeze({
      CORROBORATED: w.CORROBORATED.toString(10),
      SOURCE_ATTESTED: w.SOURCE_ATTESTED.toString(10),
      SCHEMA_VALID: w.SCHEMA_VALID.toString(10),
      HELD: w.HELD.toString(10),
    });
  }
  return civicRecordDigest('sunrey/civic/board_decision/v1', base);
}

export function buildBoardDecisionV1(
  input: Omit<Extract<BoardDecisionV1, { kind: 'APPROVE_LENS_VERSION' }>, 'digest' | 'schema'>,
): Extract<BoardDecisionV1, { kind: 'APPROVE_LENS_VERSION' }>;
export function buildBoardDecisionV1(
  input: Omit<Extract<BoardDecisionV1, { kind: 'APPROVE_EVIDENCE_WEIGHTS' }>, 'digest' | 'schema'>,
): Extract<BoardDecisionV1, { kind: 'APPROVE_EVIDENCE_WEIGHTS' }>;
export function buildBoardDecisionV1(
  input: BoardDecisionDigestInput,
): BoardDecisionV1 {
  if (input.approvers.length < 2) {
    throw new Error('board decisions require at least two approvers');
  }
  if (input.kind === 'APPROVE_EVIDENCE_WEIGHTS') {
    assertEvidenceWeightsPayload(input.payload);
  }
  const digest = boardDecisionDigest(input);
  return Object.freeze({
    schema: CIP_BOARD_DECISION_SCHEMA,
    ...input,
    approvers: Object.freeze([...new Set(input.approvers)].sort(compareCodeUnits)),
    digest,
  });
}

export function assertEvidenceWeightsPayload(payload: ApproveEvidenceWeightsPayloadV1): void {
  for (const state of COMMITMENT_EVIDENCE_STATES) {
    const value = payload.weightsQ32[state];
    if (value < 0n || value > 1n << 32n) {
      throw new RangeError(`weight for ${state} out of Q32 range`);
    }
  }
}