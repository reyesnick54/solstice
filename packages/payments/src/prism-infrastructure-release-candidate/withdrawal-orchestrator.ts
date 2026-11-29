import type { WithdrawalOrchestrationRequest } from './types.ts';
import type { WithdrawalChannelKind } from './taxonomy.ts';

export type WithdrawalOrchestrationResult =
  | {
      readonly accepted: true;
      readonly withdrawalId: string;
      readonly channel: WithdrawalChannelKind;
      readonly reservationHeld: boolean;
      readonly authorityPath: string;
    }
  | { readonly accepted: false; readonly code: string };

const CHANNEL_AUTHORITY: Readonly<Record<WithdrawalChannelKind, string>> = Object.freeze({
  FIAT_ACCOUNT_WITHDRAWAL: 'services/accounts/withdraw',
  NATIVE_SALE_PROCEEDS: 'packages/payments/src/prism-native-custody-settlement/withdrawal',
  DOMESTIC_BANK_PAYOUT: 'packages/payments/src/prism-universal-rail',
  INTERNATIONAL_BANK_PAYOUT: 'packages/payments/src/prism-universal-rail',
  MERCHANT_REFUND_PAYOUT: 'packages/payments/src/atlas/settlement-resilience',
  INSTITUTIONAL_SETTLEMENT_WITHDRAWAL: 'packages/treasury/src/atlas',
});

export class PrismWithdrawalOrchestrator {
  private readonly idempotencyIndex = new Map<string, string>();

  route(request: WithdrawalOrchestrationRequest): WithdrawalOrchestrationResult {
    const prior = this.idempotencyIndex.get(request.idempotencyKey);
    if (prior && prior !== request.withdrawalId) {
      return { accepted: false, code: 'IDEMPOTENCY_CONFLICT' };
    }
    if (request.amountMinor <= 0n) {
      return { accepted: false, code: 'AMOUNT_NON_POSITIVE' };
    }
    const channelsRequiringReservation: WithdrawalChannelKind[] = [
      'NATIVE_SALE_PROCEEDS',
      'INTERNATIONAL_BANK_PAYOUT',
      'INSTITUTIONAL_SETTLEMENT_WITHDRAWAL',
    ];
    if (channelsRequiringReservation.includes(request.channel) && !request.reservationId) {
      return { accepted: false, code: 'RESERVATION_REQUIRED' };
    }
    this.idempotencyIndex.set(request.idempotencyKey, request.withdrawalId);
    return {
      accepted: true,
      withdrawalId: request.withdrawalId,
      channel: request.channel,
      reservationHeld: request.reservationId !== null,
      authorityPath: CHANNEL_AUTHORITY[request.channel],
    };
  }
}