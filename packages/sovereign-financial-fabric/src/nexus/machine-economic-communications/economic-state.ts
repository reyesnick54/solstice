import type { MachineEconomicStateSlice } from './types.ts';
import type { MachineEconomicMessageEnvelope } from './types.ts';

export function initialMachineEconomicState(physicalOperatingState: string): MachineEconomicStateSlice {
  return Object.freeze({
    physicalOperatingState,
    reportedProductiveCapacity: null,
    verifiedProductiveCapacity: null,
    commerciallyReservedCapacity: null,
    actualDeliveredService: null,
    invoicedEconomicActivityRef: null,
    settledEconomicActivityRef: null,
  });
}

export function applyEconomicMessageToState(
  state: MachineEconomicStateSlice,
  envelope: MachineEconomicMessageEnvelope,
): MachineEconomicStateSlice {
  const payload = envelope.payload;
  switch (payload.kind) {
    case 'PRODUCTIVE_CAPACITY_UPDATE':
      return Object.freeze({
        ...state,
        reportedProductiveCapacity: `${payload.unit}:${payload.availableAmountMinor}`,
      });
    case 'CAPACITY_RESERVATION_CONFIRMATION':
      return Object.freeze({
        ...state,
        commerciallyReservedCapacity: payload.confirmedAmountMinor,
      });
    case 'SERVICE_COMPLETION_REPORT':
      return Object.freeze({
        ...state,
        actualDeliveredService: `${payload.deliveredUnit}:${payload.deliveredAmountMinor}`,
      });
    case 'SETTLEMENT_RECEIPT_REFERENCE':
      return Object.freeze({
        ...state,
        settledEconomicActivityRef: payload.settlementCapsuleRef ?? payload.prismReceiptRef,
      });
    default:
      return state;
  }
}