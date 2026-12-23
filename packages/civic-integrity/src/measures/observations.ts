import type { UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../codec/hash.ts';
import { allowedConductEventKind } from '../graph/predicates/catalog-v2.ts';
import type { CegByteSpanRef } from '../graph/nodes.ts';
import { extractNormalizedFigures } from '../claim-engine/span-entailment.ts';

export const CIP_COMMITMENT_OBSERVATION_SCHEMA = 'cip.commitment_observation.v1' as const;

export type CommitmentObservedQuantity = Readonly<{
  readonly kind: 'QUANTITY';
  readonly valueMinor: bigint;
  readonly unitId: string;
}>;

export type CommitmentObservedOccurrence = Readonly<{
  readonly kind: 'OCCURRENCE';
  readonly occurred: boolean;
}>;

export type CommitmentObserved = CommitmentObservedQuantity | CommitmentObservedOccurrence;

export type CommitmentObservationV1 = Readonly<{
  readonly schema: typeof CIP_COMMITMENT_OBSERVATION_SCHEMA;
  readonly observationId: string;
  readonly commitmentNodeId: string;
  readonly claimId: string;
  readonly eventNodeId: string;
  readonly sourceId: string;
  readonly predicateId: string;
  readonly observed: CommitmentObserved;
  readonly observedAt: UtcInstant;
  readonly byteSpanRefs: readonly CegByteSpanRef[];
  readonly recordedAt: UtcInstant;
  readonly digest: string;
}>;

export type ObservationRefusalCode =
  | 'VALUE_NOT_IN_SPAN'
  | 'UNIT_MISMATCH'
  | 'EVENT_KIND_NOT_ALLOWED'
  | 'INVALID_QUANTITY';

function observationDigest(
  body: Omit<CommitmentObservationV1, 'digest'>,
): string {
  return civicRecordDigest('sunrey/civic/commitment_observation/v1', {
    ...body,
    observed:
      body.observed.kind === 'QUANTITY'
        ? { kind: 'QUANTITY', valueMinor: body.observed.valueMinor.toString(10), unitId: body.observed.unitId }
        : body.observed,
  });
}

/** Parse first integer figure from assertion text (minor units, no float). */
export function parseQuantityMinorFromAssertion(assertionUtf8: string): bigint | undefined {
  const figures = extractNormalizedFigures(assertionUtf8);
  for (const figure of figures) {
    if (/^-?[0-9]+$/u.test(figure)) {
      return BigInt(figure);
    }
  }
  return undefined;
}

export function acceptCommitmentObservation(input: {
  readonly observationId: string;
  readonly commitmentNodeId: string;
  readonly claimId: string;
  readonly eventNodeId: string;
  readonly sourceId: string;
  readonly predicateId: string;
  readonly commitmentUnitId: string;
  readonly eventKind: string;
  readonly observed: CommitmentObserved;
  readonly observedAt: UtcInstant;
  readonly byteSpanRefs: readonly CegByteSpanRef[];
  readonly recordedAt: UtcInstant;
  readonly spanTextUtf8: string;
  readonly assertionUtf8?: string;
}): CommitmentObservationV1 | ObservationRefusalCode {
  const allowed = allowedConductEventKind(input.predicateId);
  if (!allowed.includes(input.eventKind)) {
    return 'EVENT_KIND_NOT_ALLOWED';
  }
  if (input.observed.kind === 'QUANTITY' && input.observed.unitId !== input.commitmentUnitId) {
    return 'UNIT_MISMATCH';
  }
  const figures = extractNormalizedFigures(input.spanTextUtf8);
  if (input.observed.kind === 'QUANTITY') {
    const valueStr = input.observed.valueMinor.toString(10);
    const entailed = figures.some((figure) => figure === valueStr || figure === `N:${valueStr}` || figure.endsWith(`:${valueStr}`));
    if (!entailed) {
      return 'VALUE_NOT_IN_SPAN';
    }
  } else if (input.assertionUtf8 !== undefined) {
    const lower = input.assertionUtf8.toLowerCase();
    const expectsOccurred = input.observed.occurred;
    const saysOccurred = /\b(enacted|published|occurred|yes)\b/u.test(lower);
    const saysNot = /\b(not|no|failed|absent)\b/u.test(lower);
    if (expectsOccurred && saysNot && !saysOccurred) {
      return 'VALUE_NOT_IN_SPAN';
    }
    if (!expectsOccurred && saysOccurred && !saysNot) {
      return 'VALUE_NOT_IN_SPAN';
    }
  }
  const body = Object.freeze({
    schema: CIP_COMMITMENT_OBSERVATION_SCHEMA,
    observationId: input.observationId,
    commitmentNodeId: input.commitmentNodeId,
    claimId: input.claimId,
    eventNodeId: input.eventNodeId,
    sourceId: input.sourceId,
    predicateId: input.predicateId,
    observed: input.observed,
    observedAt: input.observedAt,
    byteSpanRefs: input.byteSpanRefs,
    recordedAt: input.recordedAt,
  });
  return Object.freeze({
    ...body,
    digest: observationDigest(body),
  });
}