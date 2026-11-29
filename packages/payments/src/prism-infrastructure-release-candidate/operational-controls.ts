import { asUtcInstant } from '../../../domain/src/time.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';

import { PRISM_INFRASTRUCTURE_RC_POSTURE } from './constants.ts';
import type { OperationalRestrictionScope } from './taxonomy.ts';
import type { OperationalRestrictionRecord } from './types.ts';

export type ApplyRestrictionInput = {
  readonly restrictionId: string;
  readonly scope: OperationalRestrictionScope;
  readonly targetRef: string;
  readonly lawfulBasisRef: string;
  readonly proportionalityNote: string;
  readonly authorizationRef: string;
  readonly activeFrom: UtcInstant;
  readonly activeUntil: UtcInstant | null;
  readonly documentationRef: string;
  readonly freezeIntentForPriceSupport: boolean;
};

export type ApplyRestrictionResult =
  | { readonly ok: true; readonly record: OperationalRestrictionRecord }
  | { readonly ok: false; readonly code: string };

export class PrismOperationalControls {
  private readonly active = new Map<string, OperationalRestrictionRecord>();

  apply(input: ApplyRestrictionInput): ApplyRestrictionResult {
    if (PRISM_INFRASTRUCTURE_RC_POSTURE.arbitraryWithdrawalFreezeForbidden && input.freezeIntentForPriceSupport) {
      return { ok: false, code: 'ARBITRARY_WITHDRAWAL_FREEZE_FORBIDDEN' };
    }
    if (!input.lawfulBasisRef || !input.authorizationRef || !input.documentationRef) {
      return { ok: false, code: 'AUTHORIZATION_DOCUMENTATION_REQUIRED' };
    }
    if (!input.proportionalityNote) {
      return { ok: false, code: 'PROPORTIONALITY_NOTE_REQUIRED' };
    }
    const record: OperationalRestrictionRecord = Object.freeze({
      restrictionId: input.restrictionId,
      scope: input.scope,
      targetRef: input.targetRef,
      lawfulBasisRef: input.lawfulBasisRef,
      proportionalityNote: input.proportionalityNote,
      authorizationRef: input.authorizationRef,
      activeFrom: asUtcInstant(input.activeFrom),
      activeUntil: input.activeUntil ? asUtcInstant(input.activeUntil) : null,
      documentationRef: input.documentationRef,
    });
    this.active.set(record.restrictionId, record);
    return { ok: true, record };
  }

  listActive(): readonly OperationalRestrictionRecord[] {
    return Object.freeze([...this.active.values()]);
  }
}