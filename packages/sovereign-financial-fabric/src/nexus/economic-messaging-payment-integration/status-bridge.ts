import type { EconomicConversationFinancialStatus } from './constants.ts';
import type { EconomicConversationTransactionContext } from './types.ts';

export type AuthenticatedNexusStatusNotification = {
  readonly notificationId: string;
  readonly correlationId: string;
  readonly conversationRef: string;
  readonly economicMessageRef: string;
  readonly financialStatus: EconomicConversationFinancialStatus;
  readonly communicationStatus: string;
  readonly replayNonce: string;
  readonly issuedAt: string;
  readonly bodyCommitmentId: string;
};

export function buildEconomicConversationStatusBridgeNotification(
  ctx: EconomicConversationTransactionContext,
  input: {
    readonly notificationId: string;
    readonly replayNonce: string;
    readonly issuedAt: string;
    readonly bodyCommitmentId: string;
    readonly communicationStatus: string;
  },
): AuthenticatedNexusStatusNotification {
  return Object.freeze({
    notificationId: input.notificationId,
    correlationId: ctx.correlationId,
    conversationRef: ctx.conversationRef,
    economicMessageRef: ctx.economicMessageRef,
    financialStatus: ctx.financialStatus,
    communicationStatus: input.communicationStatus,
    replayNonce: input.replayNonce,
    issuedAt: input.issuedAt,
    bodyCommitmentId: input.bodyCommitmentId,
  });
}

export function communicationDistinctFromFinancial(
  communicationStatus: string,
  financialStatus: EconomicConversationFinancialStatus,
): boolean {
  if (communicationStatus === 'DELIVERED' || communicationStatus === 'READ') {
    return (
      financialStatus === 'AUTHORIZATION_PENDING' ||
      financialStatus === 'REJECTED' ||
      financialStatus === 'VERIFICATION_REQUIRED'
    );
  }
  return communicationStatus !== financialStatus;
}