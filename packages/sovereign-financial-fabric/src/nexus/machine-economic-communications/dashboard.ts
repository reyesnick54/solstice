import type { MachineEconomicCommunicationProfile } from './types.ts';
import type { MachineEconomicStateSlice } from './types.ts';
import type { NormalizedMachineTelemetry } from './types.ts';

export type OperatorDashboardRow = {
  readonly machineId: string;
  readonly profileId: string;
  readonly assetOperatorRef: string;
  readonly availabilityStatus: MachineEconomicCommunicationProfile['availabilityStatus'];
  readonly revocationStatus: MachineEconomicCommunicationProfile['revocationStatus'];
  readonly reportedCapacity: string | null;
  readonly reservedCapacity: string | null;
  readonly deliveredService: string | null;
  readonly staleTelemetryCount: number;
  readonly duplicateClaimsBlocked: number;
};

export function buildOperatorDashboard(input: {
  readonly profile: MachineEconomicCommunicationProfile;
  readonly state: MachineEconomicStateSlice;
  readonly telemetry: readonly NormalizedMachineTelemetry[];
  readonly duplicateClaimsBlocked: number;
}): OperatorDashboardRow {
  const staleTelemetryCount = input.telemetry.filter((t) => t.observationStatus === 'STALE').length;
  return Object.freeze({
    machineId: input.profile.machineIdentity.machineId,
    profileId: input.profile.profileId,
    assetOperatorRef: input.profile.assetOperatorRef,
    availabilityStatus: input.profile.availabilityStatus,
    revocationStatus: input.profile.revocationStatus,
    reportedCapacity: input.state.reportedProductiveCapacity,
    reservedCapacity: input.state.commerciallyReservedCapacity,
    deliveredService: input.state.actualDeliveredService,
    staleTelemetryCount,
    duplicateClaimsBlocked: input.duplicateClaimsBlocked,
  });
}