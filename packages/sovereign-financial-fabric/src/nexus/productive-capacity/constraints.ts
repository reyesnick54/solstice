import type {
  EnergyCapacityConstraints,
  GpuCapacityConstraints,
  ManufacturingCapacityConstraints,
  ProductiveCapacityOfferV1,
  ResourceSpecificConstraints,
} from './types.ts';

export function parseResourceConstraints(
  offer: ProductiveCapacityOfferV1,
  extras?: ResourceSpecificConstraints,
): ResourceSpecificConstraints | null {
  if (extras) {
    return extras;
  }
  switch (offer.resourceClassification) {
    case 'COMPUTE_GPU':
      return {
        kind: 'GPU',
        constraints: defaultGpuConstraints(offer),
      };
    case 'ENERGY_GRID':
      return {
        kind: 'ENERGY',
        constraints: defaultEnergyConstraints(offer),
      };
    case 'MANUFACTURING':
      return {
        kind: 'MANUFACTURING',
        constraints: defaultManufacturingConstraints(offer),
      };
    default:
      return null;
  }
}

function defaultGpuConstraints(offer: ProductiveCapacityOfferV1): GpuCapacityConstraints {
  return Object.freeze({
    hardwareConfiguration: offer.performanceFingerprint.hardwareModel ?? 'UNSPECIFIED_GPU',
    concurrentWorkloadLimit: 1,
    availableGpuHours: offer.availableQuantity,
    requiredMemoryGiB: offer.performanceFingerprint.memoryGiB ?? 0,
    serviceWindowStart: offer.availabilityWindowStart,
    serviceWindowEnd: offer.availabilityWindowEnd,
  });
}

function defaultEnergyConstraints(offer: ProductiveCapacityOfferV1): EnergyCapacityConstraints {
  return Object.freeze({
    deliveryLocation: offer.serviceLocation ?? 'UNSPECIFIED',
    intervalStart: offer.availabilityWindowStart,
    intervalEnd: offer.availabilityWindowEnd,
    powerLimitMw: '0',
    energyQuantityMwh: offer.availableQuantity,
    deliveryConstraints: offer.deliveryConditions,
  });
}

function defaultManufacturingConstraints(offer: ProductiveCapacityOfferV1): ManufacturingCapacityConstraints {
  return Object.freeze({
    machineAvailability: offer.serviceDescription,
    productionSchedule: `${offer.availabilityWindowStart}/${offer.availabilityWindowEnd}`,
    materialRequirements: offer.deliveryConditions,
    unitCapacity: offer.availableQuantity,
    qualityRequirements: offer.performanceRequirements,
  });
}

export function constraintsSatisfied(
  constraints: ResourceSpecificConstraints,
  reservedQuantity: string,
  windowStart: string,
  windowEnd: string,
): { readonly ok: true } | { readonly ok: false; readonly code: string } {
  const qty = BigInt(reservedQuantity);
  if (qty <= 0n) {
    return { ok: false, code: 'NON_POSITIVE_QUANTITY' };
  }
  switch (constraints.kind) {
    case 'GPU': {
      const max = BigInt(constraints.constraints.availableGpuHours);
      if (qty > max) {
        return { ok: false, code: 'GPU_HOURS_EXCEEDED' };
      }
      if (windowStart < constraints.constraints.serviceWindowStart) {
        return { ok: false, code: 'GPU_WINDOW_MISMATCH' };
      }
      if (windowEnd > constraints.constraints.serviceWindowEnd) {
        return { ok: false, code: 'GPU_WINDOW_MISMATCH' };
      }
      return { ok: true };
    }
    case 'ENERGY': {
      const max = BigInt(constraints.constraints.energyQuantityMwh);
      if (qty > max) {
        return { ok: false, code: 'ENERGY_QUANTITY_EXCEEDED' };
      }
      return { ok: true };
    }
    case 'MANUFACTURING': {
      const max = BigInt(constraints.constraints.unitCapacity);
      if (qty > max) {
        return { ok: false, code: 'MANUFACTURING_CAPACITY_EXCEEDED' };
      }
      return { ok: true };
    }
    default:
      return { ok: true };
  }
}