export const EMP_UI_PAYMENT_STATES = [
  'RECEIVED_PAYMENT_REQUEST',
  'PROPOSED_PAYMENT',
  'AWAITING_USER_APPROVAL',
  'AUTHORIZED_ACTION',
  'PROCESSING_PAYMENT',
  'VERIFIED_COMPLETED_PAYMENT',
  'REJECTED_OR_EXPIRED_REQUEST',
] as const;

export type EmpUiPaymentState = (typeof EMP_UI_PAYMENT_STATES)[number];

export function mapEmpClassificationToUiPaymentState(input: {
  readonly classification: string;
  readonly lifecycleState: string;
  readonly hasExecutionAuthority: boolean;
  readonly settlementVerified: boolean;
}): EmpUiPaymentState {
  if (input.lifecycleState === 'REJECTED' || input.lifecycleState === 'EXPIRED') {
    return 'REJECTED_OR_EXPIRED_REQUEST';
  }
  if (input.settlementVerified) {
    return 'VERIFIED_COMPLETED_PAYMENT';
  }
  if (input.hasExecutionAuthority && input.lifecycleState === 'VALIDATED') {
    return input.classification === 'INDEPENDENTLY_AUTHORIZED_INSTRUCTION'
      ? 'PROCESSING_PAYMENT'
      : 'AUTHORIZED_ACTION';
  }
  if (input.classification === 'FINANCIAL_AUTHORIZATION_REQUEST') {
    return 'RECEIVED_PAYMENT_REQUEST';
  }
  if (input.classification === 'NON_BINDING_COMMERCIAL_PROPOSAL') {
    return 'PROPOSED_PAYMENT';
  }
  return 'AWAITING_USER_APPROVAL';
}