import { PCD_SIGNATURE_ALGORITHM } from './constants.ts';
import { invoiceBodyCommitment, stripInvoiceCommitmentFields } from './commitment.ts';
import { assertInvoiceLifecycleTransition } from './lifecycle.ts';
import { pcdSimulationHmacHex } from './crypto.ts';
import { signEconomicInvoice } from './signing.ts';
import type { CreditNote, InvoiceAmendment, PcdSigningCredential, SignedEconomicInvoice } from './types.ts';

export function issueSupersedingInvoiceAmendment(input: {
  readonly original: SignedEconomicInvoice;
  readonly amended: Parameters<typeof signEconomicInvoice>[0];
  readonly amendmentReason: string;
  readonly issuedAt: string;
  readonly credential: PcdSigningCredential;
}): InvoiceAmendment {
  if (input.original.lifecycleStatus === 'PAID') {
    throw new Error('paid invoices cannot be silently amended; issue credit note');
  }
  assertInvoiceLifecycleTransition(input.original.lifecycleStatus, 'SUPERSEDED');
  const amendedInvoice = signEconomicInvoice(
    {
      ...input.amended,
      supersededByInvoiceId: null,
      lifecycleStatus: 'ISSUED',
    },
    input.credential,
  );
  return Object.freeze({
    amendmentId: `amendment:${input.original.invoiceId}:${amendedInvoice.invoiceId}`,
    originalInvoiceId: input.original.invoiceId,
    originalInvoiceCommitmentId: input.original.invoiceCommitmentId,
    amendedInvoice,
    amendmentReason: input.amendmentReason,
    issuedAt: input.issuedAt,
  });
}

export function issueCreditNote(input: {
  readonly original: SignedEconomicInvoice;
  readonly amountMinor: string;
  readonly reason: string;
  readonly issuedAt: string;
  readonly credential: PcdSigningCredential;
}): CreditNote {
  const creditNoteCommitmentId = invoiceBodyCommitment({
    ...stripInvoiceCommitmentFields(input.original),
    totalPayableMinor: input.amountMinor,
    lifecycleStatus: 'CANCELLED',
  });
  const material = JSON.stringify({
    kind: 'CREDIT_NOTE',
    originalInvoiceId: input.original.invoiceId,
    amountMinor: input.amountMinor,
    reason: input.reason,
    commitmentId: creditNoteCommitmentId,
  });
  const sig = pcdSimulationHmacHex(input.credential.secretUtf8, material);
  return Object.freeze({
    creditNoteId: `credit:${input.original.invoiceId}:${input.issuedAt}`,
    originalInvoiceId: input.original.invoiceId,
    originalInvoiceCommitmentId: input.original.invoiceCommitmentId,
    amountMinor: input.amountMinor,
    currency: input.original.currency,
    reason: input.reason,
    issuedAt: input.issuedAt,
    creditNoteCommitmentId,
    signatureAlgorithm: PCD_SIGNATURE_ALGORITHM,
    digitalSignatureHex: sig,
  });
}

export function verifyCreditNoteDoesNotMutatePaidLedger(originalStatus: SignedEconomicInvoice['lifecycleStatus']): void {
  if (originalStatus === 'PAID') {
    throw new Error('credit note does not rewrite paid ledger history');
  }
}