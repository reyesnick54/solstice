import type { EmpPaymentRequestPayload } from '../economic-message-protocol/types.ts';
import type { EcfAuthorizedContractRef } from './types.ts';

export function compareTransactionIntent(
  payload: EmpPaymentRequestPayload,
  senderRef: string,
  contracts: readonly EcfAuthorizedContractRef[],
): {
  readonly matched: boolean;
  readonly contractRef: string | null;
  readonly divergenceCodes: readonly string[];
} {
  const divergences: string[] = [];
  const match = contracts.find((c) => {
    if (c.counterpartyRef !== senderRef) {
      return false;
    }
    if (payload.invoiceRef !== null && !c.invoiceRefs.has(payload.invoiceRef)) {
      divergences.push('INVOICE_NOT_IN_CONTRACT');
      return false;
    }
    if (c.beneficiaryRef !== payload.permittedDestinationRef) {
      divergences.push('BENEFICIARY_DIVERGENCE');
      return false;
    }
    if (c.amountMinor !== payload.amount.minorUnits) {
      divergences.push('AMOUNT_DIVERGENCE');
      return false;
    }
    if (c.currency !== payload.amount.currency) {
      divergences.push('CURRENCY_DIVERGENCE');
      return false;
    }
    return true;
  });
  return Object.freeze({
    matched: match !== undefined,
    contractRef: match?.contractRef ?? null,
    divergenceCodes: divergences,
  });
}