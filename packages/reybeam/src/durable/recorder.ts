import type { UtcInstant } from '@solstice/domain';

import type { ReyBeamEnvelopeDigest, ReyBeamObjectId, ReyBeamObjectKey } from '../ids.ts';
import type { ReceiptScope } from '../receipt/scope.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';
import type { ReyBeamDurableEvidencePort, ReyBeamDurableEvidenceRef } from './evidence-port.ts';
import { REYBEAM_DURABLE_EVENT_KINDS } from './taxonomy.ts';

export type ReyBeamObjectAcceptedInput = Readonly<{
  readonly object_id: ReyBeamObjectId;
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly conversation_id: string;
  readonly observed_at: UtcInstant;
}>;

export type ReyBeamObjectQuarantinedInput = Readonly<{
  readonly object_id: ReyBeamObjectId;
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly refusal_code: string;
  readonly refusal_detail: string;
  readonly observed_at: UtcInstant;
}>;

export type ReyBeamObjectExpiredInput = Readonly<{
  readonly object_id: ReyBeamObjectId;
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly expired_at: UtcInstant;
  readonly lifetime_deadline: UtcInstant;
  readonly observed_at: UtcInstant;
}>;

export type ReyBeamReceiptIssuedInput = Readonly<{
  readonly object_id: ReyBeamObjectId;
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly receipt: ScopedReceipt;
  readonly observed_at: UtcInstant;
}>;

export type ReyBeamMessagingDeliveryAdvancedInput = Readonly<{
  readonly object_id: ReyBeamObjectId;
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly messaging_scope: string;
  readonly observed_at: UtcInstant;
  readonly idempotent_replay?: boolean;
  readonly receipt_id?: string;
}>;

export type ReyBeamDurableEventOutcome<T> = Readonly<{
  readonly outcome: T;
  readonly evidence: ReyBeamDurableEvidenceRef;
}>;

/**
 * Records ReyBeam durable lifecycle transitions by sealing exactly one Evidence
 * Vault entry per event through {@link ReyBeamDurableEvidencePort}.
 */
export class ReyBeamDurableEventRecorder {
  private readonly evidence: ReyBeamDurableEvidencePort;

  constructor(evidence: ReyBeamDurableEvidencePort) {
    this.evidence = evidence;
  }

  recordObjectAccepted(input: ReyBeamObjectAcceptedInput): ReyBeamDurableEventOutcome<{ readonly admitted: true }> {
    const evidence = this.evidence.seal({
      kind: REYBEAM_DURABLE_EVENT_KINDS.OBJECT_ACCEPTED,
      object_id: input.object_id,
      object_key: input.object_key,
      envelope_digest: input.envelope_digest,
      observed_at: input.observed_at,
      payload: Object.freeze({
        conversation_id: input.conversation_id,
        admitted: true,
      }),
    });
    return Object.freeze({ outcome: Object.freeze({ admitted: true as const }), evidence });
  }

  recordObjectQuarantined(
    input: ReyBeamObjectQuarantinedInput,
  ): ReyBeamDurableEventOutcome<{ readonly admitted: false }> {
    const evidence = this.evidence.seal({
      kind: REYBEAM_DURABLE_EVENT_KINDS.OBJECT_QUARANTINED,
      object_id: input.object_id,
      object_key: input.object_key,
      envelope_digest: input.envelope_digest,
      observed_at: input.observed_at,
      payload: Object.freeze({
        refusal_code: input.refusal_code,
        refusal_detail: input.refusal_detail,
        admitted: false,
      }),
    });
    return Object.freeze({ outcome: Object.freeze({ admitted: false as const }), evidence });
  }

  recordObjectExpired(input: ReyBeamObjectExpiredInput): ReyBeamDurableEventOutcome<{ readonly expired: true }> {
    const evidence = this.evidence.seal({
      kind: REYBEAM_DURABLE_EVENT_KINDS.OBJECT_EXPIRED,
      object_id: input.object_id,
      object_key: input.object_key,
      envelope_digest: input.envelope_digest,
      observed_at: input.observed_at,
      payload: Object.freeze({
        expired_at: input.expired_at,
        lifetime_deadline: input.lifetime_deadline,
        expired: true,
      }),
    });
    return Object.freeze({ outcome: Object.freeze({ expired: true as const }), evidence });
  }

  recordReceiptIssued(input: ReyBeamReceiptIssuedInput): ReyBeamDurableEventOutcome<{ readonly receipt_id: string }> {
    const receipt = input.receipt;
    const evidence = this.evidence.seal({
      kind: REYBEAM_DURABLE_EVENT_KINDS.RECEIPT_ISSUED,
      object_id: input.object_id,
      object_key: input.object_key,
      envelope_digest: input.envelope_digest,
      observed_at: input.observed_at,
      payload: Object.freeze({
        receipt_id: receipt.receipt_id,
        authorized_scope: receipt.authorized_scope as ReceiptScope,
        issuer_identity: receipt.issuer_identity,
        issuer_sequence: receipt.issuer_sequence,
      }),
    });
    return Object.freeze({
      outcome: Object.freeze({ receipt_id: receipt.receipt_id }),
      evidence,
    });
  }

  recordMessagingDeliveryAdvanced(
    input: ReyBeamMessagingDeliveryAdvancedInput,
  ): ReyBeamDurableEventOutcome<{ readonly messaging_scope: string }> {
    const evidence = this.evidence.seal({
      kind: REYBEAM_DURABLE_EVENT_KINDS.MESSAGING_DELIVERY_ADVANCED,
      object_id: input.object_id,
      object_key: input.object_key,
      envelope_digest: input.envelope_digest,
      observed_at: input.observed_at,
      payload: Object.freeze({
        messaging_scope: input.messaging_scope,
        idempotent_replay: input.idempotent_replay ?? false,
        receipt_id: input.receipt_id ?? null,
      }),
    });
    return Object.freeze({
      outcome: Object.freeze({ messaging_scope: input.messaging_scope }),
      evidence,
    });
  }
}