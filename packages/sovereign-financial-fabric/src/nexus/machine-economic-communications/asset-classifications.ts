/**
 * Representative productive asset classifications for machine economic profiles.
 * Maps to canonical productive taxonomy references without live provider binding.
 */

export const PRODUCTIVE_ASSET_CLASSIFICATIONS = [
  'GPU_COMPUTE_INFRASTRUCTURE',
  'DATA_CENTER',
  'CLOUD_COMPUTE_SERVICE',
  'INDUSTRIAL_ROBOT',
  'MANUFACTURING_SYSTEM',
  'ENERGY_GENERATION',
  'BATTERY_ENERGY_STORAGE',
  'LOGISTICS_EQUIPMENT',
  'AUTHORIZED_AUTONOMOUS_SERVICE',
  'DIGITAL_INFRASTRUCTURE_SERVICE',
] as const;

export type ProductiveAssetClassification = (typeof PRODUCTIVE_ASSET_CLASSIFICATIONS)[number];

export const ASSET_CLASSIFICATION_DEFAULT_UNITS: Record<ProductiveAssetClassification, readonly string[]> =
  Object.freeze({
    GPU_COMPUTE_INFRASTRUCTURE: Object.freeze(['GPU_HOUR']),
    DATA_CENTER: Object.freeze(['FACILITY_HOUR', 'KILOWATT_HOUR']),
    CLOUD_COMPUTE_SERVICE: Object.freeze(['CPU_HOUR', 'GPU_HOUR', 'STORAGE_GIGABYTE_HOUR']),
    INDUSTRIAL_ROBOT: Object.freeze(['OPERATING_HOUR', 'MANUFACTURING_UNIT_COUNT']),
    MANUFACTURING_SYSTEM: Object.freeze(['MANUFACTURING_UNIT_COUNT', 'OPERATING_HOUR']),
    ENERGY_GENERATION: Object.freeze(['KILOWATT_HOUR']),
    BATTERY_ENERGY_STORAGE: Object.freeze(['KILOWATT_HOUR']),
    LOGISTICS_EQUIPMENT: Object.freeze(['AUTHORIZED_LOGISTICS_CAPACITY_UNIT', 'OPERATING_HOUR']),
    AUTHORIZED_AUTONOMOUS_SERVICE: Object.freeze(['SERVICE_SECOND', 'OPERATING_HOUR']),
    DIGITAL_INFRASTRUCTURE_SERVICE: Object.freeze([
      'STORAGE_GIGABYTE_HOUR',
      'NETWORK_MEGABIT_SECOND',
      'OPERATING_HOUR',
    ]),
  });