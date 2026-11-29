import type { OperatorCommercialMandate } from './types.ts';
import type { MachineEconomicMessageType } from './message-types.ts';
import type { MachineEconomicMessageEnvelope } from './types.ts';

export function validateOperatorMandate(mandate: OperatorCommercialMandate): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (BigInt(mandate.maximumCommercialExposureMinor) < 0n) {
    return { ok: false, reason: 'maximum commercial exposure must be non-negative' };
  }
  if (mandate.permittedOperatingWindows.length === 0) {
    return { ok: false, reason: 'at least one operating window is required' };
  }
  return { ok: true };
}

export function mandatePermitsMessage(
  mandate: OperatorCommercialMandate,
  envelope: MachineEconomicMessageEnvelope,
  nowUtc: string,
): { readonly allowed: boolean; readonly reason: string } {
  const nowMs = Date.parse(nowUtc);
  if (nowMs > Date.parse(mandate.expiresAt)) {
    return { allowed: false, reason: 'mandate expired' };
  }
  const inWindow = mandate.permittedOperatingWindows.some((w) => {
    const start = Date.parse(w.notBefore);
    const end = Date.parse(w.notAfter);
    return nowMs >= start && nowMs <= end;
  });
  if (!inWindow) {
    return { allowed: false, reason: 'outside permitted operating window' };
  }
  if (mandate.requiresOperatorApproval.includes(envelope.messageType)) {
    return {
      allowed: false,
      reason: `message type ${envelope.messageType} requires operator approval`,
    };
  }
  const payload = envelope.payload;
  if (payload.kind === 'SERVICE_REQUEST' && !mandate.permittedServiceCategories.includes(payload.serviceCategory)) {
    return { allowed: false, reason: 'service category not permitted by mandate' };
  }
  if (
    (payload.kind === 'SERVICE_REQUEST' || payload.kind === 'SERVICE_QUOTE') &&
    mandate.permittedCounterparties.length > 0
  ) {
    const requester =
      payload.kind === 'SERVICE_REQUEST'
        ? payload.requesterRef
        : envelope.correlationId;
    if (!mandate.permittedCounterparties.includes(requester)) {
      return { allowed: false, reason: 'counterparty not permitted' };
    }
  }
  return { allowed: true, reason: 'ok' };
}

export function exposureWithinMandate(
  mandate: OperatorCommercialMandate,
  proposedExposureMinor: string,
): boolean {
  return BigInt(proposedExposureMinor) <= BigInt(mandate.maximumCommercialExposureMinor);
}

export function messageRequiresMandate(messageType: MachineEconomicMessageType): boolean {
  const commercial: readonly MachineEconomicMessageType[] = [
    'MACHINE_CAPABILITY_ADVERTISEMENT',
    'PRODUCTIVE_CAPACITY_UPDATE',
    'SERVICE_REQUEST',
    'SERVICE_QUOTE',
    'CAPACITY_RESERVATION_REQUEST',
    'CAPACITY_RESERVATION_CONFIRMATION',
    'SERVICE_START_CONFIRMATION',
    'METERED_USAGE_REPORT',
    'SERVICE_COMPLETION_REPORT',
    'DELIVERY_ATTESTATION',
    'SETTLEMENT_RECEIPT_REFERENCE',
  ];
  return commercial.includes(messageType);
}