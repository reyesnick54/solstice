import type { ImmutableApplicationObject } from '../application/application-object.ts';
import type { ReyBeamEnvelopeDigest, ReyBeamObjectKey } from '../ids.ts';

/**
 * Wave 2 settlement bridge (domain port). Integrations map objects to ActionIntent,
 * submit to the Compliance Kernel, verify Execution Authority, and post journals.
 * Implementations live outside this package (for example integration tests).
 */
export type ReyBeamOfflineSettlementRequest = Readonly<{
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly object: ImmutableApplicationObject;
  readonly sender_account_ref: string;
  readonly recipient_account_ref: string;
  readonly idempotency_key: string;
}>;

export type ReyBeamOfflineSettlementResult =
  | Readonly<{
      readonly kind: 'settled';
      readonly evidence_ref: string;
      readonly journal_fingerprint: string;
    }>
  | Readonly<{
      readonly kind: 'kernel_refused';
      readonly evidence_ref: string;
      readonly status: 'HOLD' | 'BLOCK' | 'DEFER' | 'REQUIRE_MANUAL_REVIEW' | 'ALLOW_WITHOUT_POST';
    }>
  | Readonly<{
      readonly kind: 'rejected';
      readonly code: string;
      readonly message: string;
      readonly evidence_ref: string;
    }>;

export interface ReyBeamSettlementPort {
  settleOfflineTransfer(request: ReyBeamOfflineSettlementRequest): ReyBeamOfflineSettlementResult;
}