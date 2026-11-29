/**
 * Candidate inventory-aware reservation price (research baseline only).
 * Not a validated trading strategy. Helios / Strategy Lab may replay this model.
 */
import { RESERVATION_PRICE_MODEL_ID, RESERVATION_PRICE_UNITS } from './taxonomy.ts';

export type ReservationPriceInput = {
  readonly referencePrice: bigint;
  readonly inventoryRiskCoefficient: number;
  readonly normalizedInventory: number;
  readonly estimatedVariance: number;
  readonly riskHorizonSeconds: number;
};

export type ReservationPriceBounds = {
  readonly minCoefficient: number;
  readonly maxCoefficient: number;
  readonly minNormalizedInventory: number;
  readonly maxNormalizedInventory: number;
  readonly minVariance: number;
  readonly maxVariance: number;
  readonly minHorizonSeconds: number;
  readonly maxHorizonSeconds: number;
};

export const DEFAULT_RESERVATION_BOUNDS: ReservationPriceBounds = Object.freeze({
  minCoefficient: 0,
  maxCoefficient: 1,
  minNormalizedInventory: -1,
  maxNormalizedInventory: 1,
  minVariance: 0,
  maxVariance: 10,
  minHorizonSeconds: 1,
  maxHorizonSeconds: 86_400,
});

export function validateReservationInput(
  input: ReservationPriceInput,
  bounds: ReservationPriceBounds = DEFAULT_RESERVATION_BOUNDS,
): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (input.referencePrice <= 0n) {
    return { ok: false, reason: 'NON_POSITIVE_REFERENCE' };
  }
  if (
    input.inventoryRiskCoefficient < bounds.minCoefficient ||
    input.inventoryRiskCoefficient > bounds.maxCoefficient
  ) {
    return { ok: false, reason: 'COEFFICIENT_OUT_OF_BOUNDS' };
  }
  if (input.normalizedInventory < bounds.minNormalizedInventory || input.normalizedInventory > bounds.maxNormalizedInventory) {
    return { ok: false, reason: 'INVENTORY_OUT_OF_BOUNDS' };
  }
  if (input.estimatedVariance < bounds.minVariance || input.estimatedVariance > bounds.maxVariance) {
    return { ok: false, reason: 'VARIANCE_OUT_OF_BOUNDS' };
  }
  if (input.riskHorizonSeconds < bounds.minHorizonSeconds || input.riskHorizonSeconds > bounds.maxHorizonSeconds) {
    return { ok: false, reason: 'HORIZON_OUT_OF_BOUNDS' };
  }
  return { ok: true };
}

/**
 * reservation_price =
 *   reference_price
 *   - inventory_risk_coefficient * normalized_inventory * estimated_variance * risk_horizon
 *
 * Variance and horizon are dimensionless scalars in simulation units; output remains price_units.
 */
export function candidateReservationPrice(input: ReservationPriceInput): bigint {
  const check = validateReservationInput(input);
  if (!check.ok) {
    throw new TypeError(check.reason);
  }
  const adjustment =
    input.inventoryRiskCoefficient *
    input.normalizedInventory *
    input.estimatedVariance *
    input.riskHorizonSeconds;
  const delta = BigInt(Math.round(adjustment));
  const price = input.referencePrice - delta;
  return price > 0n ? price : 1n;
}

export function reservationPriceModelDocumentation(): {
  readonly modelId: typeof RESERVATION_PRICE_MODEL_ID;
  readonly units: typeof RESERVATION_PRICE_UNITS;
  readonly validatedStrategy: false;
} {
  return Object.freeze({
    modelId: RESERVATION_PRICE_MODEL_ID,
    units: RESERVATION_PRICE_UNITS,
    validatedStrategy: false,
  });
}

export function volatilitySpreadMultiplier(volatilityEstimateBps: bigint, baseSpreadBps: bigint): bigint {
  const volFactor = volatilityEstimateBps > 0n ? 10_000n + volatilityEstimateBps : 10_000n;
  return (baseSpreadBps * volFactor) / 10_000n;
}