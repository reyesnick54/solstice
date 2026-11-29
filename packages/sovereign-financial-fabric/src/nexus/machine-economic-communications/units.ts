/**
 * Versioned machine measurement units. Incomparable units must not blend without a documented conversion model.
 */

export const MACHINE_MEASUREMENT_UNITS = [
  'GPU_HOUR',
  'CPU_HOUR',
  'KILOWATT_HOUR',
  'STORAGE_GIGABYTE_HOUR',
  'MANUFACTURING_UNIT_COUNT',
  'OPERATING_HOUR',
  'AUTHORIZED_LOGISTICS_CAPACITY_UNIT',
  'FACILITY_HOUR',
  'NETWORK_MEGABIT_SECOND',
  'SERVICE_SECOND',
  'INFERENCE_UNIT',
] as const;

export type MachineMeasurementUnit = (typeof MACHINE_MEASUREMENT_UNITS)[number];

export const MACHINE_UNIT_COMPATIBILITY_FAMILIES = Object.freeze({
  COMPUTE_TIME: Object.freeze(['GPU_HOUR', 'CPU_HOUR', 'FACILITY_HOUR'] as const),
  ENERGY: Object.freeze(['KILOWATT_HOUR'] as const),
  STORAGE_TIME: Object.freeze(['STORAGE_GIGABYTE_HOUR'] as const),
  PRODUCTION_COUNT: Object.freeze(['MANUFACTURING_UNIT_COUNT'] as const),
  DURATION: Object.freeze(['OPERATING_HOUR', 'SERVICE_SECOND'] as const),
  LOGISTICS: Object.freeze(['AUTHORIZED_LOGISTICS_CAPACITY_UNIT'] as const),
  BANDWIDTH: Object.freeze(['NETWORK_MEGABIT_SECOND'] as const),
  INFERENCE: Object.freeze(['INFERENCE_UNIT'] as const),
});

export type UnitConversionModelRef = {
  readonly conversionModelId: string;
  readonly fromUnit: MachineMeasurementUnit;
  readonly toUnit: MachineMeasurementUnit;
  readonly policyCommitment: string;
};

export function unitsAreComparable(
  a: MachineMeasurementUnit,
  b: MachineMeasurementUnit,
): boolean {
  if (a === b) {
    return true;
  }
  for (const family of Object.values(MACHINE_UNIT_COMPATIBILITY_FAMILIES)) {
    if ((family as readonly string[]).includes(a) && (family as readonly string[]).includes(b)) {
      return true;
    }
  }
  return false;
}

export function assertUnitCombination(
  units: readonly MachineMeasurementUnit[],
  conversionModels: readonly UnitConversionModelRef[],
): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (units.length <= 1) {
    return { ok: true };
  }
  const unique = [...new Set(units)];
  for (let i = 0; i < unique.length; i += 1) {
    for (let j = i + 1; j < unique.length; j += 1) {
      const left = unique[i]!;
      const right = unique[j]!;
      if (unitsAreComparable(left, right)) {
        continue;
      }
      const hasModel = conversionModels.some(
        (m) =>
          (m.fromUnit === left && m.toUnit === right) || (m.fromUnit === right && m.toUnit === left),
      );
      if (!hasModel) {
        return {
          ok: false,
          reason: `Incomparable units ${left} and ${right} require a documented conversion model`,
        };
      }
    }
  }
  return { ok: true };
}

export type TypedQuantity = {
  readonly unit: MachineMeasurementUnit;
  readonly amountMinor: string;
};