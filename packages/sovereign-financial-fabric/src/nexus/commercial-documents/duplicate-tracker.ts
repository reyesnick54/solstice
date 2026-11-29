import { pcdObjectCommitment } from './crypto.ts';
import { PCD_INVOICE_TERMS_DOMAIN } from './constants.ts';
import type { SignedEconomicInvoice } from './types.ts';

export type DuplicateInvoiceKey = {
  readonly duplicateKeyId: string;
  readonly issuerLegalEntityRef: string;
  readonly invoiceNumber: string;
  readonly contractReference: string;
  readonly invoiceId: string;
};

export function duplicateInvoiceKey(invoice: Pick<
  SignedEconomicInvoice,
  'issuerLegalEntityRef' | 'invoiceNumber' | 'contractReference' | 'invoiceId'
>): DuplicateInvoiceKey {
  const duplicateKeyId = pcdObjectCommitment(PCD_INVOICE_TERMS_DOMAIN, {
    kind: 'DUPLICATE_INVOICE_KEY',
    issuerLegalEntityRef: invoice.issuerLegalEntityRef,
    invoiceNumber: invoice.invoiceNumber,
    contractReference: invoice.contractReference,
  });
  return Object.freeze({
    duplicateKeyId,
    issuerLegalEntityRef: invoice.issuerLegalEntityRef,
    invoiceNumber: invoice.invoiceNumber,
    contractReference: invoice.contractReference,
    invoiceId: invoice.invoiceId,
  });
}

export class InMemoryDuplicateInvoiceTracker {
  private readonly byKey = new Map<string, string>();
  private readonly paidKeys = new Set<string>();

  register(invoice: SignedEconomicInvoice): { readonly ok: boolean; readonly existingInvoiceId: string | null } {
    const key = duplicateInvoiceKey(invoice);
    const existing = this.byKey.get(key.duplicateKeyId);
    if (existing && existing !== invoice.invoiceId) {
      return Object.freeze({ ok: false, existingInvoiceId: existing });
    }
    this.byKey.set(key.duplicateKeyId, invoice.invoiceId);
    return Object.freeze({ ok: true, existingInvoiceId: null });
  }

  markPaid(invoice: SignedEconomicInvoice): void {
    const key = duplicateInvoiceKey(invoice);
    this.paidKeys.add(key.duplicateKeyId);
  }

  isDuplicatePaymentRisk(invoice: SignedEconomicInvoice): boolean {
    const key = duplicateInvoiceKey(invoice);
    if (!this.paidKeys.has(key.duplicateKeyId)) {
      return false;
    }
    const registered = this.byKey.get(key.duplicateKeyId);
    return registered !== undefined && registered !== invoice.invoiceId;
  }
}