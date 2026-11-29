import type { UtcInstant } from '../../../domain/src/time.ts';
import type { OffRampExchangePort } from './exchange-port.ts';
import type { NativeAssetSaleIntent } from './types.ts';

export type NativeAvailabilityInput = {
  readonly intent: NativeAssetSaleIntent;
  readonly exchange: OffRampExchangePort;
  readonly now: UtcInstant;
  readonly saleAuthorized: boolean;
};

export type NativeAvailabilityDecision = {
  readonly ok: boolean;
  readonly reasons: readonly string[];
  readonly availableQuantity: bigint;
  readonly reservedQuantity: bigint;
  readonly pendingTransferQuantity: bigint;
};

export function verifyNativeAssetAvailability(input: NativeAvailabilityInput): NativeAvailabilityDecision {
  const reasons: string[] = [];
  if (!input.exchange.walletRegistered(input.intent.authorizedPrincipal)) {
    reasons.push('wallet_not_registered');
  }
  const position = input.exchange.nativePosition(input.intent.authorizedPrincipal, input.intent.nativeAssetId);
  if (input.intent.nativeQuantity <= 0n) {
    reasons.push('invalid_quantity');
  }
  if (position.available < input.intent.nativeQuantity) {
    reasons.push('insufficient_available_balance');
  }
  if (position.reserved > 0n && position.available < input.intent.nativeQuantity) {
    reasons.push('existing_reservations_reduce_availability');
  }
  if (position.pendingSettlement > 0n) {
    reasons.push('pending_settlement_reduces_spendable_balance');
  }
  if (!input.saleAuthorized) {
    reasons.push('sale_not_authorized');
  }
  if (input.now >= input.intent.expiresAt) {
    reasons.push('intent_expired');
  }
  return Object.freeze({
    ok: reasons.length === 0,
    reasons: Object.freeze(reasons),
    availableQuantity: position.available,
    reservedQuantity: position.reserved,
    pendingTransferQuantity: position.pendingSettlement,
  });
}