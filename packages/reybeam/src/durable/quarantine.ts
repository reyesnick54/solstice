import type { UtcInstant } from '@solstice/domain';

import type { ReyBeamEnvelopeDigest, ReyBeamObjectId } from '../ids.ts';

/**
 * Minimal durable arrival binding used before application processing.
 * Adapters persist opaque payload refs; the domain reasons only on identity fields.
 */
export type DurableObjectArrival = Readonly<{
  readonly object_id: ReyBeamObjectId;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  /** Stable ref for human review (e.g. storage key or transport attempt id). */
  readonly arrival_ref: string;
}>;

export type EnvelopeDigestConflict = Readonly<{
  readonly object_id: ReyBeamObjectId;
  readonly envelope_digests: readonly ReyBeamEnvelopeDigest[];
  readonly quarantined_at: UtcInstant;
  readonly arrival_refs: readonly string[];
  readonly reason: 'ENVELOPE_DIGEST_CONFLICT';
}>;

export type DurableQuarantineIngestOutcome =
  | { readonly kind: 'applied' }
  | { readonly kind: 'duplicate' }
  | { readonly kind: 'quarantined'; readonly conflict: EnvelopeDigestConflict };

export type DurableConflictQuarantine = Readonly<{
  ingest(arrival: DurableObjectArrival, observedAt: UtcInstant): DurableQuarantineIngestOutcome;
  appliedDigest(object_id: ReyBeamObjectId): ReyBeamEnvelopeDigest | null;
  isQuarantined(object_id: ReyBeamObjectId): boolean;
  listConflicts(): readonly EnvelopeDigestConflict[];
}>;

export function envelopeDigestConflict(
  left: Pick<DurableObjectArrival, 'object_id' | 'envelope_digest'>,
  right: Pick<DurableObjectArrival, 'object_id' | 'envelope_digest'>,
): boolean {
  return left.object_id === right.object_id && left.envelope_digest !== right.envelope_digest;
}

export function createDurableConflictQuarantine(): DurableConflictQuarantine {
  const applied = new Map<ReyBeamObjectId, ReyBeamEnvelopeDigest>();
  const arrivalRefsByDigest = new Map<string, string>();
  const quarantined = new Set<ReyBeamObjectId>();
  const conflicts: EnvelopeDigestConflict[] = [];

  const digestKey = (object_id: ReyBeamObjectId, envelope_digest: ReyBeamEnvelopeDigest): string =>
    `${object_id}\0${envelope_digest}`;

  const openConflict = (
    object_id: ReyBeamObjectId,
    digests: Iterable<ReyBeamEnvelopeDigest>,
    observedAt: UtcInstant,
    refs: Iterable<string>,
  ): EnvelopeDigestConflict => {
    const envelope_digests = Object.freeze([...new Set(digests)]);
    const arrival_refs = Object.freeze([...new Set(refs)]);
    return Object.freeze({
      object_id,
      envelope_digests,
      quarantined_at: observedAt,
      arrival_refs,
      reason: 'ENVELOPE_DIGEST_CONFLICT' as const,
    });
  };

  const quarantineObject = (conflict: EnvelopeDigestConflict): EnvelopeDigestConflict => {
    const idx = conflicts.findIndex((row) => row.object_id === conflict.object_id);
    if (idx >= 0) {
      conflicts[idx] = conflict;
    } else {
      conflicts.push(conflict);
    }
    quarantined.add(conflict.object_id);
    applied.delete(conflict.object_id);
    return conflict;
  };

  return Object.freeze({
    ingest(arrival: DurableObjectArrival, observedAt: UtcInstant): DurableQuarantineIngestOutcome {
      arrivalRefsByDigest.set(digestKey(arrival.object_id, arrival.envelope_digest), arrival.arrival_ref);

      if (quarantined.has(arrival.object_id)) {
        const existing = conflicts.find((row) => row.object_id === arrival.object_id);
        const digests = new Set(existing?.envelope_digests ?? []);
        digests.add(arrival.envelope_digest);
        const refs = new Set(existing?.arrival_refs ?? []);
        refs.add(arrival.arrival_ref);
        const conflict = quarantineObject(
          openConflict(arrival.object_id, digests, observedAt, refs),
        );
        return { kind: 'quarantined', conflict };
      }

      const priorDigest = applied.get(arrival.object_id);
      if (priorDigest === undefined) {
        applied.set(arrival.object_id, arrival.envelope_digest);
        return { kind: 'applied' };
      }

      if (priorDigest === arrival.envelope_digest) {
        return { kind: 'duplicate' };
      }

      const priorRef =
        arrivalRefsByDigest.get(digestKey(arrival.object_id, priorDigest)) ?? 'unknown-prior-arrival';
      const conflict = quarantineObject(
        openConflict(
          arrival.object_id,
          [priorDigest, arrival.envelope_digest],
          observedAt,
          [priorRef, arrival.arrival_ref],
        ),
      );
      return { kind: 'quarantined', conflict };
    },

    appliedDigest(object_id: ReyBeamObjectId): ReyBeamEnvelopeDigest | null {
      if (quarantined.has(object_id)) {
        return null;
      }
      return applied.get(object_id) ?? null;
    },

    isQuarantined(object_id: ReyBeamObjectId): boolean {
      return quarantined.has(object_id);
    },

    listConflicts(): readonly EnvelopeDigestConflict[] {
      return Object.freeze([...conflicts]);
    },
  });
}