import type { HeliosCommercialAdvisory, PaymentSchedule, ProgrammableCommercialAgreement, SignedEconomicInvoice } from './types.ts';

export function heliosSummarizeInvoice(invoice: SignedEconomicInvoice): HeliosCommercialAdvisory {
  return Object.freeze({
    advisoryId: `helios:invoice-summary:${invoice.invoiceId}`,
    kind: 'INVOICE_SUMMARY',
    summaryUtf8: `Invoice ${invoice.invoiceNumber} from ${invoice.issuerLegalEntityRef} total ${invoice.totalPayableMinor} ${invoice.currency} due ${invoice.dueDate}`,
    createsObligation: false,
    executesPayment: false,
  });
}

export function heliosCompareAgreementTerms(
  left: ProgrammableCommercialAgreement,
  right: ProgrammableCommercialAgreement,
): HeliosCommercialAdvisory {
  const sameVersion = left.agreementVersion === right.agreementVersion;
  return Object.freeze({
    advisoryId: `helios:term-compare:${left.agreementId}:${right.agreementId}`,
    kind: 'CONTRACT_TERM_COMPARISON',
    summaryUtf8: sameVersion
      ? 'Versions match'
      : `Version delta ${left.agreementVersion} vs ${right.agreementVersion}; pricing commitment differs=${left.signedTermsCommitmentId !== right.signedTermsCommitmentId}`,
    createsObligation: false,
    executesPayment: false,
  });
}

export function heliosDetectDuplicateObligations(invoiceNumbers: readonly string[]): HeliosCommercialAdvisory | null {
  const seen = new Set<string>();
  for (const num of invoiceNumbers) {
    if (seen.has(num)) {
      return Object.freeze({
        advisoryId: `helios:dup:${num}`,
        kind: 'DUPLICATE_OBLIGATION',
        summaryUtf8: `Possible duplicate invoice number ${num}`,
        createsObligation: false,
        executesPayment: false,
      });
    }
    seen.add(num);
  }
  return null;
}

export function heliosAnalyzePaymentSchedule(schedule: PaymentSchedule): HeliosCommercialAdvisory {
  return Object.freeze({
    advisoryId: `helios:schedule:${schedule.scheduleId}`,
    kind: 'PAYMENT_SCHEDULE_ANALYSIS',
    summaryUtf8: `Schedule has ${schedule.milestones.length} milestones for agreement ${schedule.agreementId}@${schedule.agreementVersion}`,
    createsObligation: false,
    executesPayment: false,
  });
}