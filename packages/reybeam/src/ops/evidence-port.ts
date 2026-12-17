import type { UtcInstant } from '@solstice/domain';

import { REYBEAM_OPS_EVENT_KINDS, type ReyBeamOpsEventKind } from './ops-taxonomy.ts';

export type ReyBeamOpsEvidenceRef = Readonly<{
  readonly evidenceId: string;
  readonly kind: ReyBeamOpsEventKind;
}>;

export type ReyBeamOpsEvidenceSealInput = Readonly<{
  readonly kind: ReyBeamOpsEventKind;
  readonly observed_at: UtcInstant;
  readonly payload: Readonly<Record<string, string | number | boolean | null>>;
}>;

export type ReyBeamOpsEvidencePort = Readonly<{
  seal(input: ReyBeamOpsEvidenceSealInput): ReyBeamOpsEvidenceRef;
}>;

export { REYBEAM_OPS_EVENT_KINDS };