import { InMemoryDuplicateInvoiceTracker } from './duplicate-tracker.ts';
import { InMemoryCommercialDocumentStore } from './store.ts';
import { signCommercialAgreement, signEconomicInvoice, signPaymentRequest } from './signing.ts';
import type { BuildAgreementInput, BuildInvoiceInput, BuildPaymentRequestInput } from './signing.ts';
import type { PcdSigningCredential } from './types.ts';
import { verifySignedEconomicInvoice } from './verification.ts';

export type CommercialDocumentService = {
  readonly store: InMemoryCommercialDocumentStore;
  readonly duplicates: InMemoryDuplicateInvoiceTracker;
  issueInvoice(input: BuildInvoiceInput, credential: PcdSigningCredential): ReturnType<typeof signEconomicInvoice>;
  issueAgreement(input: BuildAgreementInput, credential: PcdSigningCredential): ReturnType<typeof signCommercialAgreement>;
  issuePaymentRequest(input: BuildPaymentRequestInput, credential: PcdSigningCredential): ReturnType<typeof signPaymentRequest>;
};

export function createCommercialDocumentService(): CommercialDocumentService {
  const store = new InMemoryCommercialDocumentStore();
  const duplicates = new InMemoryDuplicateInvoiceTracker();

  return Object.freeze({
    store,
    duplicates,
    issueInvoice(input, credential) {
      const invoice = signEconomicInvoice(input, credential);
      const reg = duplicates.register(invoice);
      if (!reg.ok) {
        throw new Error(`duplicate invoice: existing ${reg.existingInvoiceId}`);
      }
      store.putInvoice(invoice);
      return invoice;
    },
    issueAgreement(input, credential) {
      const agreement = signCommercialAgreement(input, credential);
      store.putAgreement(agreement);
      return agreement;
    },
    issuePaymentRequest(input, credential) {
      const request = signPaymentRequest(input, credential);
      store.putPaymentRequest(request);
      return request;
    },
  });
}

export function verifyStoredInvoice(
  service: CommercialDocumentService,
  invoiceId: string,
  credential: PcdSigningCredential,
  nowUtc: string,
): ReturnType<typeof verifySignedEconomicInvoice> | null {
  const invoice = service.store.getInvoice(invoiceId);
  if (!invoice) {
    return null;
  }
  const duplicateRisk = service.duplicates.isDuplicatePaymentRisk(invoice);
  return verifySignedEconomicInvoice(invoice, credential, { nowUtc }, duplicateRisk);
}