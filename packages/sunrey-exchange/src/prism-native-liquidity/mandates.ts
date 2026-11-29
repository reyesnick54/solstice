import { FORBIDDEN_MANDATE_FIELDS } from './taxonomy.ts';
import type { MarketMakerMandate } from './types.ts';

export function mandateContainsForbiddenPriceTarget(mandate: MarketMakerMandate | Record<string, unknown>): boolean {
  for (const key of FORBIDDEN_MANDATE_FIELDS) {
    if (key in mandate && (mandate as Record<string, unknown>)[key] !== undefined) {
      return true;
    }
  }
  return false;
}

export function validateMarketMakerMandate(mandate: MarketMakerMandate): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (mandateContainsForbiddenPriceTarget(mandate)) {
    return { ok: false, reason: 'UNAUTHORIZED_PRICE_APPRECIATION_TARGET' };
  }
  if (mandate.maxInventory <= 0n || mandate.maxPositionSize <= 0n || mandate.maxOrderSize <= 0n) {
    return { ok: false, reason: 'NON_POSITIVE_LIMIT' };
  }
  if (mandate.maxOrderSize > mandate.maxPositionSize || mandate.maxPositionSize > mandate.maxInventory) {
    return { ok: false, reason: 'LIMIT_HIERARCHY_VIOLATION' };
  }
  if (mandate.spreadParametersBps.minimum > mandate.spreadParametersBps.maximum) {
    return { ok: false, reason: 'INVALID_SPREAD_RANGE' };
  }
  if (mandate.maxOpenOrderExposure < mandate.maxOrderSize) {
    return { ok: false, reason: 'OPEN_ORDER_EXPOSURE_TOO_LOW' };
  }
  return { ok: true };
}

export function orderWithinMandate(input: {
  readonly mandate: MarketMakerMandate;
  readonly quantity: bigint;
  readonly openExposure: bigint;
  readonly positionSize: bigint;
  readonly inventoryUsed: bigint;
}): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (input.quantity > input.mandate.maxOrderSize) {
    return { ok: false, reason: 'MAX_ORDER_SIZE' };
  }
  if (input.openExposure + input.quantity > input.mandate.maxOpenOrderExposure) {
    return { ok: false, reason: 'MAX_OPEN_ORDER_EXPOSURE' };
  }
  if (input.positionSize > input.mandate.maxPositionSize) {
    return { ok: false, reason: 'MAX_POSITION_SIZE' };
  }
  if (input.inventoryUsed > input.mandate.maxInventory) {
    return { ok: false, reason: 'MAX_INVENTORY' };
  }
  return { ok: true };
}