import type { UtcInstant } from '@solstice/domain';

import type { ReyBeamObjectKey } from '../ids.ts';
import { evaluateObjectDelivery, type ReyBeamDedupStore } from '../durable/dedup.ts';

export type ReyBeamDoubleSpendSuspect = Readonly<{
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: string;
  readonly suspected_at: UtcInstant;
  readonly idempotency_key: string;
}>;

export const REYBEAM_DOUBLE_SPEND_RECOVERY_ACTIONS = [
  'FREEZE_OBJECT_KEY',
  'QUARANTINE_INGRESS',
  'SEAL_EVIDENCE',
  'KERNEL_REVIEW_REQUIRED',
  'COMPENSATING_JOURNAL_VIA_KERNEL_ONLY',
] as const;

export type ReyBeamDoubleSpendRecoveryAction = (typeof REYBEAM_DOUBLE_SPEND_RECOVERY_ACTIONS)[number];

export type ReyBeamDoubleSpendRecoveryPlan = Readonly<{
  readonly suspect: ReyBeamDoubleSpendSuspect;
  readonly actions: readonly ReyBeamDoubleSpendRecoveryAction[];
  readonly auto_journal: false;
  readonly notes: string;
}>;

/**
 * Recovery after a suspected offline double-spend observation.
 * Never posts a ledger journal; compensating entries require Kernel ALLOW + Execution Authority.
 */
export function planDoubleSpendRecovery(
  store: ReyBeamDedupStore,
  suspect: ReyBeamDoubleSpendSuspect,
): ReyBeamDoubleSpendRecoveryPlan {
  const admission = evaluateObjectDelivery(store, {
    object_key: suspect.object_key,
    envelope_digest: suspect.envelope_digest as never,
  });

  const actions: ReyBeamDoubleSpendRecoveryAction[] = [
    'SEAL_EVIDENCE',
    'KERNEL_REVIEW_REQUIRED',
  ];

  if (admission.outcome === 'tombstoned' && admission.reason === 'spent') {
    actions.unshift('FREEZE_OBJECT_KEY', 'QUARANTINE_INGRESS');
  } else if (admission.outcome === 'digest_conflict') {
    actions.unshift('FREEZE_OBJECT_KEY', 'QUARANTINE_INGRESS');
  }

  if (suspect.idempotency_key.trim().length > 0) {
    actions.push('COMPENSATING_JOURNAL_VIA_KERNEL_ONLY');
  }

  return Object.freeze({
    suspect,
    actions: Object.freeze(actions),
    auto_journal: false,
    notes:
      'ReyBeam durable state may tombstone or quarantine only. Ledger correction is a new compensating journal through Kernel ALLOW and signed Execution Authority.',
  });
}