import { createHash } from 'node:crypto';

import type { ReyBeamKillSwitchFlip, ReyBeamKillSwitchScope } from './kill-switch-types.ts';

export function killSwitchAuditDigest(input: Readonly<{
  readonly scope: ReyBeamKillSwitchScope;
  readonly targetRef: string;
  readonly engaged: boolean;
  readonly reason: string;
  readonly flipSequence: number;
  readonly observedAt: string;
  readonly actorKind: string;
}>): string {
  const payload = JSON.stringify({
    scope: input.scope,
    target_ref: input.targetRef,
    engaged: input.engaged,
    reason: input.reason,
    flip_sequence: input.flipSequence,
    observed_at: input.observedAt,
    actor_kind: input.actorKind,
  });
  return createHash('sha256').update(payload).digest('hex');
}

export function orderedKillSwitchFlips(flips: readonly ReyBeamKillSwitchFlip[]): readonly ReyBeamKillSwitchFlip[] {
  return Object.freeze([...flips].sort((left, right) => left.flipSequence - right.flipSequence));
}