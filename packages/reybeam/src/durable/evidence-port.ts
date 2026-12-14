import type { UtcInstant } from '@solstice/domain';

import type { ReyBeamEnvelopeDigest, ReyBeamObjectId, ReyBeamObjectKey } from '../ids.ts';
import type { ReceiptScope } from '../receipt/scope.ts';
import type { ReyBeamDurableEventKind } from './taxonomy.ts';

export type ReyBeamDurableEvidenceRef = Readonly<{
  readonly evidenceId: string;
  readonly kind: ReyBeamDurableEventKind;
}>;

export type ReyBeamDurableEvidenceSealInput = Readonly<{
  readonly kind: ReyBeamDurableEventKind;
  readonly object_id: ReyBeamObjectId;
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly observed_at: UtcInstant;
  readonly payload: Readonly<Record<string, string | number | boolean | null>>;
}>;

/**
 * Outbound port for sealing ReyBeam durable lifecycle events. Implementations bind
 * to `packages/evidence` in the persistence or service layer.
 */
export type ReyBeamDurableEvidencePort = Readonly<{
  seal(input: ReyBeamDurableEvidenceSealInput): ReyBeamDurableEvidenceRef;
}>;