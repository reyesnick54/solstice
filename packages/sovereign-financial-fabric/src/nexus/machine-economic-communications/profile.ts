import { M2M_SCHEMA_VERSION } from './constants.ts';
import { ASSET_CLASSIFICATION_DEFAULT_UNITS } from './asset-classifications.ts';
import { MACHINE_COMMUNICATION_TYPES, PERMITTED_COMMERCIAL_OPERATIONS } from './message-types.ts';
import type { MachineEconomicCommunicationProfile } from './types.ts';
import type { DeviceCredentialRef, MachineIdentityRef } from './types.ts';
import type { ProductiveAssetClassification } from './asset-classifications.ts';

export type BuildProfileInput = {
  readonly profileId: string;
  readonly machineIdentity: MachineIdentityRef;
  readonly productiveAssetRef: string;
  readonly assetOperatorRef: string;
  readonly controllingPrincipalRef: string;
  readonly deviceCredential: DeviceCredentialRef;
  readonly resourceClassification: ProductiveAssetClassification;
  readonly supportedServiceCapabilities: readonly string[];
  readonly availabilityStatus?: MachineEconomicCommunicationProfile['availabilityStatus'];
  readonly jurisdictionCode: string;
  readonly securityQualification?: MachineEconomicCommunicationProfile['securityQualification'];
  readonly operatorMandateRef: string;
  readonly mandateVersion: string;
  readonly updatedAt: string;
};

export function buildMachineEconomicCommunicationProfile(
  input: BuildProfileInput,
): MachineEconomicCommunicationProfile | { readonly ok: false; readonly reason: string } {
  if (input.deviceCredential.revoked) {
    return { ok: false, reason: 'device credential is revoked' };
  }
  const units = ASSET_CLASSIFICATION_DEFAULT_UNITS[input.resourceClassification];
  const profile = Object.freeze({
    schemaVersion: M2M_SCHEMA_VERSION,
    profileId: input.profileId,
    machineIdentity: input.machineIdentity,
    productiveAssetRef: input.productiveAssetRef,
    assetOperatorRef: input.assetOperatorRef,
    controllingPrincipalRef: input.controllingPrincipalRef,
    deviceCredential: input.deviceCredential,
    resourceClassification: input.resourceClassification,
    supportedServiceCapabilities: Object.freeze([...input.supportedServiceCapabilities]),
    availabilityStatus: input.availabilityStatus ?? 'AVAILABLE',
    capacityMeasurementUnits: Object.freeze([...units]),
    authorizedCommunicationTypes: Object.freeze([...MACHINE_COMMUNICATION_TYPES]),
    permittedCommercialOperations: Object.freeze([...PERMITTED_COMMERCIAL_OPERATIONS]),
    jurisdictionCode: input.jurisdictionCode,
    securityQualification: input.securityQualification ?? 'SIMULATION_DEVICE',
    credentialExpiration: input.deviceCredential.expiresAt,
    revocationStatus: 'ACTIVE',
    operatorMandateRef: input.operatorMandateRef,
    mandateVersion: input.mandateVersion,
    updatedAt: input.updatedAt,
  });
  return profile as MachineEconomicCommunicationProfile;
}

export function profileIsActive(profile: MachineEconomicCommunicationProfile, nowUtc: string): boolean {
  if (profile.revocationStatus !== 'ACTIVE') {
    return false;
  }
  if (profile.deviceCredential.revoked) {
    return false;
  }
  return Date.parse(nowUtc) < Date.parse(profile.credentialExpiration);
}