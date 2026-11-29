import type { ProofOfEconomicIntent } from '../proof-of-economic-intent/types.ts';
import type { SignedPaymentRequest, SignedEconomicInvoice } from './types.ts';

export type PrismQuotationSlot = {
  readonly quotationRef: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly expiresAt: string;
};

export type PrismEscPaymentRequestBinding = {
  readonly paymentRequestCommitmentId: string;
  readonly proofOfEconomicIntentRef: string | null;
  readonly quotationRef: string | null;
  readonly settlementCapsuleId: string | null;
  readonly isNotExecutionAuthority: true;
};

export function bindPaymentRequestToPrismQuotation(
  request: SignedPaymentRequest,
  quotation: PrismQuotationSlot | null,
): { readonly ok: boolean; readonly reasons: readonly string[] } {
  const reasons: string[] = [];
  if (quotation) {
    if (request.quotationRef !== quotation.quotationRef) {
      reasons.push('quotation ref mismatch');
    }
    if (request.amountMinor !== quotation.amountMinor || request.currency !== quotation.currency) {
      reasons.push('quotation amount mismatch');
    }
  }
  return Object.freeze({ ok: reasons.length === 0, reasons: Object.freeze(reasons) });
}

export function bindPaymentRequestToPei(
  request: SignedPaymentRequest,
  pei: ProofOfEconomicIntent | null,
): PrismEscPaymentRequestBinding {
  return Object.freeze({
    paymentRequestCommitmentId: request.requestCommitmentId,
    proofOfEconomicIntentRef: pei?.proofId ?? request.proofOfEconomicIntentRef,
    quotationRef: request.quotationRef,
    settlementCapsuleId: pei?.correlation.settlementCapsuleId ?? null,
    isNotExecutionAuthority: true,
  });
}

export function correlateInvoiceToEconomicMessage(invoice: SignedEconomicInvoice): string {
  return JSON.stringify({
    schema: 'sunrey.sff3.commercial-invoice-correlation.v1',
    invoiceId: invoice.invoiceId,
    invoiceCommitmentId: invoice.invoiceCommitmentId,
    economicMessageRef: invoice.economicMessageRef,
    isNotOnChainPublication: true,
  });
}