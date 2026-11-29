import { M2M_SCHEMA_VERSION } from './constants.ts';
import { buildMachineEconomicCommunicationProfile } from './profile.ts';
import { payloadCommitmentMaterial, signMachineEconomicEnvelope, seedFromDeviceLabel } from './signing.ts';
import type {
  CapabilityAdvertisementPayload,
  MachineEconomicMessageEnvelope,
  OperatorCommercialMandate,
} from './types.ts';
import type { MachineEconomicCommunicationProfile } from './types.ts';
import type { MachineEconomicMessageType } from './message-types.ts';
import type { MachineMeasurementUnit } from './units.ts';
import { ed25519FromSeed } from './signing.ts';

export const FIXTURE_NOW = '2026-11-29T10:00:00.000Z' as const;
export const FIXTURE_EXPIRES = '2026-11-29T14:00:00.000Z' as const;
export const FIXTURE_MACHINE_ID = 'machine:gpu-cluster-sim-01' as const;
export const FIXTURE_DEVICE_SEED_LABEL = 'gpu-cluster-sim-01-device' as const;

export function fixtureDeviceCredential() {
  const seed = seedFromDeviceLabel(FIXTURE_DEVICE_SEED_LABEL);
  const keys = ed25519FromSeed(seed);
  return Object.freeze({
    credentialId: 'cred:gpu-cluster-sim-01',
    publicKeyHex: keys.publicKeyHex,
    suiteId: 'SUNREY_ED25519_V1',
    hardwareBacked: false,
    attestationRef: null,
    expiresAt: '2027-01-01T00:00:00.000Z',
    revoked: false,
  });
}

export function fixtureGpuClusterProfile(): MachineEconomicCommunicationProfile {
  const built = buildMachineEconomicCommunicationProfile({
    profileId: 'profile:gpu-cluster-sim-01',
    machineIdentity: Object.freeze({
      machineId: FIXTURE_MACHINE_ID,
      nexusEconomicIdentityRef: 'nexus-sei:gpu-cluster-sim-01',
      machineEconomyIdentityRef: 'machine-economy:gpu-cluster-sim-01',
    }),
    productiveAssetRef: 'productive-asset:gpu-cluster-dc-west',
    assetOperatorRef: 'operator:datacenter-west',
    controllingPrincipalRef: 'principal:datacenter-west-llc',
    deviceCredential: fixtureDeviceCredential(),
    resourceClassification: 'GPU_COMPUTE_INFRASTRUCTURE',
    supportedServiceCapabilities: Object.freeze(['GPU_COMPUTE', 'AI_TRAINING_SLICE']),
    jurisdictionCode: 'US-CA',
    operatorMandateRef: 'mandate:gpu-cluster-sim-01',
    mandateVersion: '1',
    updatedAt: FIXTURE_NOW,
  });
  if ('ok' in built && built.ok === false) {
    throw new Error(built.reason);
  }
  return built as MachineEconomicCommunicationProfile;
}

export function fixtureOperatorMandate(): OperatorCommercialMandate {
  return Object.freeze({
    mandateId: 'mandate:gpu-cluster-sim-01',
    mandateVersion: '1',
    machineId: FIXTURE_MACHINE_ID,
    permittedServiceCategories: Object.freeze(['GPU_COMPUTE', 'AI_TRAINING_SLICE']),
    permittedCounterparties: Object.freeze(['enterprise-agent:acme-research']),
    approvedPricingBoundariesMinor: Object.freeze(['1000000', '5000000000']),
    maximumCommercialExposureMinor: '10000000000',
    permittedOperatingWindows: Object.freeze([
      Object.freeze({ notBefore: '2026-01-01T00:00:00.000Z', notAfter: '2027-01-01T00:00:00.000Z' }),
    ]),
    resourceAllocationRestrictions: Object.freeze(['no-spot-preempt-without-notice']),
    requiresOperatorApproval: Object.freeze(['SETTLEMENT_RECEIPT_REFERENCE' as MachineEconomicMessageType]),
    issuedBy: 'operator:datacenter-west',
    expiresAt: '2027-01-01T00:00:00.000Z',
  }) as OperatorCommercialMandate;
}

export function buildSignedEnvelope<T extends MachineEconomicMessageEnvelope['payload']>(
  input: {
    readonly envelopeId: string;
    readonly messageType: MachineEconomicMessageEnvelope['messageType'];
    readonly profile: MachineEconomicCommunicationProfile;
    readonly correlationId: string;
    readonly nonce: string;
    readonly payload: T;
  },
): MachineEconomicMessageEnvelope {
  const payloadCommitment = payloadCommitmentMaterial(input.payload);
  const seed = seedFromDeviceLabel(FIXTURE_DEVICE_SEED_LABEL);
  const binding = {
    envelopeId: input.envelopeId,
    messageType: input.messageType,
    profileId: input.profile.profileId,
    nonce: input.nonce,
    payloadCommitment,
    createdAt: FIXTURE_NOW,
  };
  const deviceSignature = signMachineEconomicEnvelope(seed, binding);
  return Object.freeze({
    schemaVersion: M2M_SCHEMA_VERSION,
    envelopeId: input.envelopeId,
    messageType: input.messageType,
    profileId: input.profile.profileId,
    machineId: input.profile.machineIdentity.machineId,
    correlationId: input.correlationId,
    nonce: input.nonce,
    createdAt: FIXTURE_NOW,
    expiresAt: FIXTURE_EXPIRES,
    payloadCommitment,
    deviceSignature,
    communicationPlane: 'ECONOMIC_COMMUNICATION',
    settlementAuthorization: false,
    nativeMintAuthorization: false,
    payload: input.payload,
  });
}

export const FIXTURE_CAPABILITY_AD = buildSignedEnvelope({
  envelopeId: 'env:cap-ad-01',
  messageType: 'MACHINE_CAPABILITY_ADVERTISEMENT',
  profile: fixtureGpuClusterProfile(),
  correlationId: 'corr:cap-ad-01',
  nonce: 'nonce:cap-ad-01',
  payload: Object.freeze({
    kind: 'MACHINE_CAPABILITY_ADVERTISEMENT',
    capabilities: Object.freeze(['GPU_COMPUTE']),
    capacityUnits: Object.freeze(['GPU_HOUR' as MachineMeasurementUnit]),
    availabilityWindows: Object.freeze([
      Object.freeze({ notBefore: FIXTURE_NOW, notAfter: FIXTURE_EXPIRES }),
    ]),
    approvedCommercialTermsRef: 'terms:gpu-standard-sim',
    expectedDeliveryCharacteristics: Object.freeze(['LOW_LATENCY_INTERCONNECT']),
    resourceConstraints: Object.freeze(['MAX_8_GPU_PER_JOB']),
  }) satisfies CapabilityAdvertisementPayload,
});