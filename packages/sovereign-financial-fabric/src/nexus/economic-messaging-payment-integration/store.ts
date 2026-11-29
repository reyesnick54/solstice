import {
  applyIdempotentReplay,
  assertValidIdempotencyKey,
  idempotencyFingerprint,
  type IdempotencyRecord,
} from '@solstice/sff-shared-foundations';
import type { IdempotencyRecordState } from '../../../../sff-shared-foundations/src/idempotency/requirements.ts';

export type EconomicInstructionConsumptionRecord = IdempotencyRecord & {
  readonly economicMessageRef: string;
  readonly financialEffectDigest: string | null;
};

export class InMemoryEconomicInstructionStore {
  readonly #records = new Map<string, EconomicInstructionConsumptionRecord>();

  consumeInstruction(input: {
    readonly actorId: string;
    readonly corridorId: string;
    readonly idempotencyKey: string;
    readonly actionType: string;
    readonly economicMessageRef: string;
    readonly now: string;
    readonly incomingState: IdempotencyRecordState;
    readonly resultCommitmentId: string | null;
  }): { readonly duplicate: boolean; readonly record: EconomicInstructionConsumptionRecord } {
    assertValidIdempotencyKey(input.idempotencyKey);
    const fingerprint = idempotencyFingerprint({
      actorId: input.actorId,
      corridorId: input.corridorId,
      idempotencyKey: input.idempotencyKey,
      actionType: input.actionType,
    });
    const existing = this.#records.get(fingerprint);
    if (existing?.state === 'COMPLETED') {
      return { duplicate: true, record: existing };
    }
    const base: EconomicInstructionConsumptionRecord = existing ?? {
      fingerprint,
      state: 'ACCEPTED',
      firstSeenAt: input.now,
      lastSeenAt: input.now,
      resultCommitmentId: null,
      economicMessageRef: input.economicMessageRef,
      financialEffectDigest: null,
    };
    const next = applyIdempotentReplay(base, input.incomingState, input.resultCommitmentId, input.now);
    const record: EconomicInstructionConsumptionRecord = Object.freeze({
      ...next,
      economicMessageRef: input.economicMessageRef,
      financialEffectDigest: input.resultCommitmentId,
    });
    this.#records.set(fingerprint, record);
    return { duplicate: false, record };
  }

  getByMessageRef(messageRef: string): EconomicInstructionConsumptionRecord | null {
    for (const row of this.#records.values()) {
      if (row.economicMessageRef === messageRef) {
        return row;
      }
    }
    return null;
  }
}