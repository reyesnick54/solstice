import type { UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../../codec/hash.ts';
import { compareUtcInstant } from '../../graph/time.ts';
import { compareCodeUnits } from '../fixed-public.ts';
import type {
  CipBoardDecisionKind,
  CipBoardDecisionPayload,
  CipBoardDecisionV1,
} from './types.ts';
import { CIP_BOARD_DECISION_SCHEMA } from './types.ts';

export const CIP_BOARD_MIN_APPROVERS = 2 as const;

export type ProposeBoardDecisionInput = Readonly<{
  readonly decisionId: string;
  readonly kind: CipBoardDecisionKind;
  readonly effectiveAt: UtcInstant;
  readonly recordedAt: UtcInstant;
  readonly payload: CipBoardDecisionPayload;
  readonly approvers: readonly string[];
  readonly dissents?: readonly string[];
  readonly recusals?: readonly string[];
}>;

export type BoardDecisionRefusal = Readonly<{
  readonly code: 'INSUFFICIENT_QUORUM' | 'KIND_PAYLOAD_MISMATCH' | 'DUPLICATE_DECISION_ID';
  readonly message: string;
}>;

function normalizeIds(ids: readonly string[]): readonly string[] {
  return Object.freeze([...new Set(ids.filter((id) => id.length > 0))].sort(compareCodeUnits));
}

function assertPayloadKind(kind: CipBoardDecisionKind, payload: CipBoardDecisionPayload): BoardDecisionRefusal | null {
  if (payload.kind !== kind) {
    return {
      code: 'KIND_PAYLOAD_MISMATCH',
      message: `payload kind ${payload.kind} does not match decision kind ${kind}`,
    };
  }
  return null;
}

export function boardDecisionDigest(input: Omit<CipBoardDecisionV1, 'decisionDigest'>): string {
  return civicRecordDigest('sunrey/civic/board_decision/v1', {
    schemaVersion: input.schemaVersion,
    decisionId: input.decisionId,
    kind: input.kind,
    effectiveAt: input.effectiveAt,
    recordedAt: input.recordedAt,
    payload: input.payload,
    dissents: [...input.dissents],
    recusals: [...input.recusals],
    approvers: [...input.approvers],
  });
}

export function sealBoardDecision(input: ProposeBoardDecisionInput): CipBoardDecisionV1 | BoardDecisionRefusal {
  const mismatch = assertPayloadKind(input.kind, input.payload);
  if (mismatch) {
    return mismatch;
  }
  const approvers = normalizeIds(input.approvers);
  if (approvers.length < CIP_BOARD_MIN_APPROVERS) {
    return {
      code: 'INSUFFICIENT_QUORUM',
      message: `board decisions require at least ${CIP_BOARD_MIN_APPROVERS} approvers`,
    };
  }
  const dissents = normalizeIds(input.dissents ?? []);
  const recusals = normalizeIds(input.recusals ?? []);
  const base = Object.freeze({
    schemaVersion: CIP_BOARD_DECISION_SCHEMA,
    decisionId: input.decisionId,
    kind: input.kind,
    effectiveAt: input.effectiveAt,
    recordedAt: input.recordedAt,
    payload: input.payload,
    dissents,
    recusals,
    approvers,
  });
  return Object.freeze({
    ...base,
    decisionDigest: boardDecisionDigest(base),
  });
}

/** Append-only log of sealed board decisions. */
export class BoardDecisionLog {
  private readonly byId = new Map<string, CipBoardDecisionV1>();
  private readonly decisions: CipBoardDecisionV1[] = [];

  append(input: ProposeBoardDecisionInput): CipBoardDecisionV1 | BoardDecisionRefusal {
    if (this.byId.has(input.decisionId)) {
      return { code: 'DUPLICATE_DECISION_ID', message: `decision ${input.decisionId} already recorded` };
    }
    const sealed = sealBoardDecision(input);
    if ('code' in sealed) {
      return sealed;
    }
    this.byId.set(sealed.decisionId, sealed);
    this.decisions.push(sealed);
    return sealed;
  }

  listEntries(): readonly CipBoardDecisionV1[] {
    return Object.freeze([...this.decisions]);
  }

  get(decisionId: string): CipBoardDecisionV1 | undefined {
    return this.byId.get(decisionId);
  }
}

export function decisionInForce(
  log: BoardDecisionLog,
  kind: CipBoardDecisionKind,
  asOf: UtcInstant,
): CipBoardDecisionV1 | undefined {
  const candidates = log
    .listEntries()
    .filter((row) => row.kind === kind && compareUtcInstant(row.effectiveAt, asOf) <= 0)
    .sort((a, b) => {
      const byEffective = compareUtcInstant(b.effectiveAt, a.effectiveAt);
      if (byEffective !== 0) {
        return byEffective;
      }
      return compareCodeUnits(b.decisionId, a.decisionId);
    });
  return candidates[0];
}