import type { EmpPaymentRequestPayload } from '../economic-message-protocol/types.ts';
import type { NexusEconomicMessageEnvelope } from '../economic-message-protocol/types.ts';
import type { EcfAuthorizedContractRef } from './types.ts';

const UNSUPPORTED_INSTRUMENTS = ['UNSUPPORTED_CRYPTO_PURCHASE', 'EXTERNAL_UNLISTED_TOKEN'];
const SUSPICIOUS_URGENCY_MARKERS = ['urgent wire now', 'immediate transfer required', 'act within 1 hour'];

export function evaluatePaymentRequestSecurity(input: {
  readonly envelope: NexusEconomicMessageEnvelope;
  readonly payload: EmpPaymentRequestPayload;
  readonly seenInvoiceRefs: ReadonlySet<string>;
  readonly authorizedContracts: readonly EcfAuthorizedContractRef[];
  readonly nowUtc: string;
}): { readonly ok: boolean; readonly reasonCodes: readonly string[]; readonly suspicious: boolean } {
  const reasons: string[] = [];
  let suspicious = false;

  if (input.payload.expiresAt <= input.nowUtc || input.envelope.expiresAt <= input.nowUtc) {
    reasons.push('EXPIRED_PAYMENT_REQUEST');
  }

  if (input.payload.invoiceRef !== null && input.seenInvoiceRefs.has(input.payload.invoiceRef)) {
    reasons.push('DUPLICATE_INVOICE');
  }

  if (input.payload.amount.kind !== 'MONEY_MINOR_UNITS' || !input.payload.amount.currency.match(/^[A-Z]{3}$/)) {
    reasons.push('INCONSISTENT_CURRENCY_DENOMINATION');
  }

  const purposeLower = input.payload.paymentPurpose.toLowerCase();
  if (SUSPICIOUS_URGENCY_MARKERS.some((m) => purposeLower.includes(m))) {
    reasons.push('SUSPICIOUS_PAYMENT_URGENCY');
    suspicious = true;
  }

  if (UNSUPPORTED_INSTRUMENTS.some((i) => purposeLower.includes(i.toLowerCase().replace(/_/g, ' ')))) {
    reasons.push('UNSUPPORTED_PAYMENT_INSTRUMENT');
  }
  if (purposeLower.includes('buy bitcoin') || purposeLower.includes('external cryptocurrency purchase')) {
    reasons.push('UNAUTHORIZED_EXTERNAL_CRYPTO_PURCHASE');
  }

  const matching = input.authorizedContracts.find(
    (c) =>
      c.counterpartyRef === input.envelope.senderIdentityRef &&
      (input.payload.invoiceRef === null || c.invoiceRefs.has(input.payload.invoiceRef)),
  );
  if (matching) {
    if (matching.beneficiaryRef !== input.payload.permittedDestinationRef) {
      reasons.push('UNEXPECTED_BENEFICIARY_CHANGE');
    }
    if (matching.amountMinor !== input.payload.amount.minorUnits) {
      reasons.push('MODIFIED_FINANCIAL_AMOUNT');
    }
    if (matching.currency !== input.payload.amount.currency) {
      reasons.push('MODIFIED_CURRENCY');
    }
  } else if (
    input.envelope.messageType === 'INVOICE' ||
    input.envelope.messageType === 'PAYMENT_REQUEST'
  ) {
    suspicious = true;
    reasons.push('NO_MATCHING_AUTHORIZED_CONTRACT');
  }

  return Object.freeze({ ok: reasons.length === 0, reasonCodes: reasons, suspicious });
}