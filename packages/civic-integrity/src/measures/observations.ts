import type { UtcInstant } from '@solstice/domain';

import {
  observationQuantityEntailedBySpans,
  type CipEntailmentCitation,
  type CipSpanEvidencePort,
} from '../claim-engine/span-entailment.ts';
import { civicRecordDigest } from '../codec/hash.ts';
import { claimId, type ClaimId } from '../status/status.ts';
import {
  conductEventAllowedForPredicate,
  resolvePredicateDefinitionV2,
  type CivicPredicateDefinitionV2,
} from '../graph/predicates/catalog.ts';
import type { CegCommitmentNode, CegEventNode } from '../graph/nodes.ts';

export const CIP_COMMITMENT_OBSERVATION_SCHEMA = 'cip.commitment_observation.v1' as const;

export type CommitmentObservedQuantityV1 = Readonly<{
  readonly kind: 'QUANTITY';
  readonly valueMinor: bigint;
  readonly unitId: string;
}>;

export type CommitmentObservedOccurrenceV1 = Readonly<{
  readonly kind: 'OCCURRENCE';
  readonly occurred: boolean;
}>;

export type CommitmentObservedV1 = CommitmentObservedQuantityV1 | CommitmentObservedOccurrenceV1;

export type CommitmentObservationV1 = Readonly<{
  readonly schema: typeof CIP_COMMITMENT_OBSERVATION_SCHEMA;
  readonly observationId: string;
  readonly commitmentNodeId: string;
  readonly claimId: ClaimId;
  readonly eventNodeId: string;
  readonly sourceId: string;
  readonly predicateId: string;
  readonly observed: CommitmentObservedV1;
  readonly observedAt: UtcInstant;
  readonly byteSpanRefs: readonly { readonly offset: bigint; readonly length: bigint }[];
  readonly recordedAt: UtcInstant;
  readonly digest: string;
}>;

export const OBSERVATION_REFUSAL_CODES = [
  'VALUE_NOT_IN_SPAN',
  'UNIT_MISMATCH',
  'EVENT_KIND_NOT_ALLOWED',
  'PREDICATE_UNKNOWN',
  'KIND_MISMATCH',
] as const;

export type ObservationRefusalCode = (typeof OBSERVATION_REFUSAL_CODES)[number];

export type ObservationRefusal = Readonly<{
  readonly ok: false;
  readonly code: ObservationRefusalCode;
  readonly detail: string;
}>;

export function commitmentObservationDigest(
  body: Omit<CommitmentObservationV1, 'digest' | 'schema'>,
): string {
  return civicRecordDigest('sunrey/civic/commitment_observation/v1', {
    schema: CIP_COMMITMENT_OBSERVATION_SCHEMA,
    observationId: body.observationId,
    commitmentNodeId: body.commitmentNodeId,
    claimId: body.claimId,
    eventNodeId: body.eventNodeId,
    sourceId: body.sourceId,
    predicateId: body.predicateId,
    observed:
      body.observed.kind === 'QUANTITY'
        ? { kind: 'QUANTITY', valueMinor: body.observed.valueMinor.toString(10), unitId: body.observed.unitId }
        : { kind: 'OCCURRENCE', occurred: body.observed.occurred },
    observedAt: body.observedAt,
    byteSpanRefs: body.byteSpanRefs.map((span) => ({
      offset: span.offset.toString(10),
      length: span.length.toString(10),
    })),
    recordedAt: body.recordedAt,
  });
}

export function buildCommitmentObservationV1(
  input: Omit<CommitmentObservationV1, 'digest' | 'schema'>,
): CommitmentObservationV1 {
  const digest = commitmentObservationDigest(input);
  return Object.freeze({
    schema: CIP_COMMITMENT_OBSERVATION_SCHEMA,
    ...input,
    digest,
  });
}

export function validateCommitmentObservationProposal(input: {
  readonly commitment: CegCommitmentNode;
  readonly event: CegEventNode;
  readonly predicate: CivicPredicateDefinitionV2;
  readonly observed: CommitmentObservedV1;
  readonly assertionUtf8: string;
  readonly citations: readonly CipEntailmentCitation[];
  readonly evidence: CipSpanEvidencePort;
}): ObservationRefusal | { readonly ok: true } {
  if (input.predicate.evaluationKind === 'QUANTITY' && input.observed.kind !== 'QUANTITY') {
    return { ok: false, code: 'KIND_MISMATCH', detail: 'predicate expects QUANTITY observation' };
  }
  if (input.predicate.evaluationKind === 'OCCURRENCE' && input.observed.kind !== 'OCCURRENCE') {
    return { ok: false, code: 'KIND_MISMATCH', detail: 'predicate expects OCCURRENCE observation' };
  }
  if (!conductEventAllowedForPredicate(input.predicate, input.event.eventKind)) {
    return {
      ok: false,
      code: 'EVENT_KIND_NOT_ALLOWED',
      detail: `${input.event.eventKind} not allowed for ${input.predicate.predicateId}`,
    };
  }
  if (input.observed.kind === 'QUANTITY') {
    if (input.observed.unitId !== input.commitment.unit.unitId) {
      return { ok: false, code: 'UNIT_MISMATCH', detail: 'observation unit does not match commitment' };
    }
    const entailment = observationQuantityEntailedBySpans(
      {
        assertionUtf8: input.assertionUtf8,
        valueMinor: input.observed.valueMinor,
        citations: input.citations,
      },
      input.evidence,
    );
    if (!entailment.ok) {
      return {
        ok: false,
        code: 'VALUE_NOT_IN_SPAN',
        detail: entailment.reason,
      };
    }
  }
  return { ok: true };
}

export function resolveObservationPredicate(
  commitment: CegCommitmentNode,
): CivicPredicateDefinitionV2 | undefined {
  return resolvePredicateDefinitionV2(commitment.predicate);
}

export function proposedFactClaimId(value: string): ClaimId {
  return claimId(value);
}