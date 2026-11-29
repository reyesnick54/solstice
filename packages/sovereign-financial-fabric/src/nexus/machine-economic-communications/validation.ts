import { messageRequiresMandate, mandatePermitsMessage } from './mandates.ts';
import { profileIsActive } from './profile.ts';
import { registerEconomicMessageClaim } from './deduplication.ts';
import { evaluateMessageFreshness } from './replay.ts';
import { assertEconomicPlaneOnly } from './separation-guards.ts';
import {
  envelopeBindingFromMessage,
  payloadCommitmentMaterial,
  verifyMachineEconomicEnvelope,
} from './signing.ts';
import { isMachineEconomicMessageType, MACHINE_MESSAGE_TYPE_REGISTRY } from './message-types.ts';
import type { OperatorCommercialMandate } from './types.ts';
import type { MachineEconomicCommunicationProfile } from './types.ts';
import type { MachineEconomicMessageEnvelope } from './types.ts';
import type { ProductiveClaimLedger } from './deduplication.ts';
import type { ReplayTracker } from './replay.ts';

export type ValidateMessageContext = {
  readonly nowUtc: string;
  readonly profile: MachineEconomicCommunicationProfile;
  readonly mandate: OperatorCommercialMandate | null;
  readonly replay: ReplayTracker;
  readonly claimLedger: ProductiveClaimLedger;
};

export type ValidateMessageResult =
  | { readonly ok: true; readonly claimKey: string }
  | { readonly ok: false; readonly code: string; readonly reason: string };

export function validateMachineEconomicMessage(
  envelope: MachineEconomicMessageEnvelope,
  context: ValidateMessageContext,
): ValidateMessageResult {
  if (!isMachineEconomicMessageType(envelope.messageType)) {
    return { ok: false, code: 'UNKNOWN_MESSAGE_TYPE', reason: 'unknown machine message type' };
  }
  if (envelope.payload.kind !== envelope.messageType) {
    return { ok: false, code: 'PAYLOAD_KIND_MISMATCH', reason: 'payload kind must match message type' };
  }
  const separation = assertEconomicPlaneOnly(envelope);
  if (!separation.ok) {
    return { ok: false, code: separation.code, reason: separation.reason };
  }
  if (!profileIsActive(context.profile, context.nowUtc)) {
    return { ok: false, code: 'PROFILE_INACTIVE', reason: 'machine profile inactive or credential expired' };
  }
  if (envelope.profileId !== context.profile.profileId) {
    return { ok: false, code: 'PROFILE_MISMATCH', reason: 'envelope profile does not match context' };
  }
  const commitment = payloadCommitmentMaterial(envelope.payload);
  if (commitment !== envelope.payloadCommitment) {
    return { ok: false, code: 'PAYLOAD_COMMITMENT_MISMATCH', reason: 'payload commitment invalid' };
  }
  const binding = envelopeBindingFromMessage(envelope);
  const verified = verifyMachineEconomicEnvelope(
    context.profile.deviceCredential.publicKeyHex,
    binding,
    envelope.deviceSignature,
  );
  if (!verified) {
    return { ok: false, code: 'INVALID_DEVICE_SIGNATURE', reason: 'device signature verification failed' };
  }
  const freshness = evaluateMessageFreshness(envelope, context.nowUtc);
  if (!freshness.fresh) {
    return { ok: false, code: 'STALE_OR_EXPIRED', reason: freshness.reason };
  }
  if (!context.replay.consumeNonce(envelope.nonce, envelope.expiresAt)) {
    return { ok: false, code: 'REPLAY_DETECTED', reason: 'nonce already consumed' };
  }
  const registry = MACHINE_MESSAGE_TYPE_REGISTRY[envelope.messageType];
  if (registry.requiresMandateBinding && messageRequiresMandate(envelope.messageType)) {
    if (context.mandate === null) {
      return { ok: false, code: 'MANDATE_REQUIRED', reason: 'operator mandate required' };
    }
    const mandateCheck = mandatePermitsMessage(context.mandate, envelope, context.nowUtc);
    if (!mandateCheck.allowed) {
      return { ok: false, code: 'MANDATE_DENIED', reason: mandateCheck.reason };
    }
  }
  const claim = registerEconomicMessageClaim(context.claimLedger, envelope);
  if (!claim.accepted) {
    return { ok: false, code: 'DUPLICATE_PRODUCTIVE_CLAIM', reason: 'duplicate economic message claim' };
  }
  return { ok: true, claimKey: claim.claimKey };
}