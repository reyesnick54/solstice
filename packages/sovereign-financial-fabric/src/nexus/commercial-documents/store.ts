import type { ProgrammableCommercialAgreement, SignedEconomicInvoice, SignedPaymentRequest } from './types.ts';

export class InMemoryCommercialDocumentStore {
  private readonly invoices = new Map<string, SignedEconomicInvoice>();
  private readonly invoiceVersions = new Map<string, readonly SignedEconomicInvoice[]>();
  private readonly agreements = new Map<string, ProgrammableCommercialAgreement>();
  private readonly agreementVersions = new Map<string, readonly ProgrammableCommercialAgreement[]>();
  private readonly paymentRequests = new Map<string, SignedPaymentRequest>();

  putInvoice(invoice: SignedEconomicInvoice): void {
    this.invoices.set(invoice.invoiceId, invoice);
    const versions = this.invoiceVersions.get(invoice.invoiceNumber) ?? [];
    this.invoiceVersions.set(invoice.invoiceNumber, Object.freeze([...versions, invoice]));
  }

  getInvoice(invoiceId: string): SignedEconomicInvoice | null {
    return this.invoices.get(invoiceId) ?? null;
  }

  listInvoiceVersions(invoiceNumber: string): readonly SignedEconomicInvoice[] {
    return this.invoiceVersions.get(invoiceNumber) ?? [];
  }

  putAgreement(agreement: ProgrammableCommercialAgreement): void {
    const versionKey = `${agreement.agreementId}:${agreement.agreementVersion}`;
    this.agreements.set(versionKey, agreement);
    const hist = this.agreementVersions.get(agreement.agreementId) ?? [];
    this.agreementVersions.set(agreement.agreementId, Object.freeze([...hist, agreement]));
  }

  getAgreement(agreementId: string, version: string): ProgrammableCommercialAgreement | null {
    return this.agreements.get(`${agreementId}:${version}`) ?? null;
  }

  listAgreementVersions(agreementId: string): readonly ProgrammableCommercialAgreement[] {
    return this.agreementVersions.get(agreementId) ?? [];
  }

  putPaymentRequest(request: SignedPaymentRequest): void {
    this.paymentRequests.set(request.requestId, request);
  }

  getPaymentRequest(requestId: string): SignedPaymentRequest | null {
    return this.paymentRequests.get(requestId) ?? null;
  }
}