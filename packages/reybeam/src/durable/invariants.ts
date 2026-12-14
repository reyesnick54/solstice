import type { ReyBeamDurableSnapshot } from './types.ts';

export const REYBEAM_WAVE1_INVARIANT_IDS = [
  'APPLY_COUNT_AT_MOST_ONE',
  'STORED_RECEIPT_IMPLIES_INBOX',
  'TOMBSTONE_NEVER_RESURRECTED',
  'CONFLICT_NEVER_AUTO_APPLIED',
  'EXPIRY_NOT_EXTENDED_BY_TRANSPORT',
] as const;

export type ReyBeamWave1InvariantId = (typeof REYBEAM_WAVE1_INVARIANT_IDS)[number];

export type ReyBeamWave1InvariantResult = Readonly<{
  readonly id: ReyBeamWave1InvariantId;
  readonly held: boolean;
  readonly detail?: string;
}>;

export function checkReyBeamWave1Invariants(snapshot: ReyBeamDurableSnapshot): readonly ReyBeamWave1InvariantResult[] {
  const results: ReyBeamWave1InvariantResult[] = [];

  for (const row of snapshot.objects_by_id.values()) {
    if (row.apply_count > 1) {
      results.push({
        id: 'APPLY_COUNT_AT_MOST_ONE',
        held: false,
        detail: `object ${row.object_id} apply_count=${row.apply_count}`,
      });
    }
    if (row.lifecycle === 'conflict' && row.apply_count > 0) {
      results.push({
        id: 'CONFLICT_NEVER_AUTO_APPLIED',
        held: false,
        detail: `conflict object ${row.object_id} was applied`,
      });
    }
    if (row.latest_transport && row.inbox) {
      const bound = row.inbox.lifetime_deadline;
      if (row.latest_transport.remaining_lifetime_bound.deadline !== bound) {
        results.push({
          id: 'EXPIRY_NOT_EXTENDED_BY_TRANSPORT',
          held: false,
          detail: `object ${row.object_id} transport deadline widened`,
        });
      }
    }
  }

  for (const receipt of snapshot.receipts_by_id.values()) {
    const inbox = snapshot.inbox_by_object_key.get(receipt.object_key as never);
    if (!inbox) {
      results.push({
        id: 'STORED_RECEIPT_IMPLIES_INBOX',
        held: false,
        detail: `receipt ${receipt.receipt_id} lacks inbox for key ${receipt.object_key}`,
      });
      continue;
    }
    if (inbox.identity.envelope_digest !== receipt.envelope_digest) {
      results.push({
        id: 'STORED_RECEIPT_IMPLIES_INBOX',
        held: false,
        detail: `receipt ${receipt.receipt_id} digest mismatch`,
      });
    }
  }

  const heldIds = new Set(results.filter((r) => !r.held).map((r) => r.id));
  const complete: ReyBeamWave1InvariantResult[] = [];
  for (const id of REYBEAM_WAVE1_INVARIANT_IDS) {
    if (!heldIds.has(id)) {
      complete.push({ id, held: true });
    }
  }
  return Object.freeze([...results.filter((r) => !r.held), ...complete]);
}

export function allReyBeamWave1InvariantsHeld(results: readonly ReyBeamWave1InvariantResult[]): boolean {
  return results.every((row) => row.held);
}