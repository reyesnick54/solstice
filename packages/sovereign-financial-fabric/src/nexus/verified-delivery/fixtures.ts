import { buildContractualDeliverySpecification } from './commitment.ts';
import { buildDeliveryEvidencePolicy } from './policies.ts';
import type { ContractualDeliverySpecification, ContractualPricingRule, VdelSigningCredential } from './types.ts';
import { VDEL_SCHEMA_VERSION } from './constants.ts';

export const VDEL_FIXTURE_NOW = '2026-03-15T12:00:00.000Z' as const;
export const VDEL_FIXTURE_WINDOW_START = '2026-03-15T00:00:00.000Z' as const;
export const VDEL_FIXTURE_WINDOW_END = '2026-03-22T23:59:59.000Z' as const;
export const VDEL_FIXTURE_AGREEMENT = 'agreement:gpu-enterprise-100h' as const;
export const VDEL_FIXTURE_RESERVATION = 'reservation:gpu-pool-100h' as const;
export const VDEL_FIXTURE_CUSTOMER = 'identity:customer:acme-ai-lab' as const;
export const VDEL_FIXTURE_PROVIDER = 'identity:provider:nebula-compute' as const;
export const VDEL_FIXTURE_ASSET = 'productive:gpu-cluster:us-west-7' as const;

export const VDEL_GPU_PRICING: ContractualPricingRule = Object.freeze({
  mode: 'PER_UNIT_MINOR',
  unitPriceMinor: '200',
  fixedAmountMinor: null,
  currency: 'USD',
  milestoneSchedule: Object.freeze([]),
});

export function vdelFixtureCredentials(): readonly VdelSigningCredential[] {
  return Object.freeze([
    Object.freeze({
      principalRef: VDEL_FIXTURE_PROVIDER,
      secretUtf8: 'vdel-provider-sim-secret',
      credentialId: 'cred:provider:gpu',
      expiresAt: '2027-01-01T00:00:00.000Z',
      revokedAt: null,
    }),
    Object.freeze({
      principalRef: 'device:gpu-meter:us-west-7',
      secretUtf8: 'vdel-device-sim-secret',
      credentialId: 'cred:device:gpu-meter',
      expiresAt: '2027-01-01T00:00:00.000Z',
      revokedAt: null,
    }),
    Object.freeze({
      principalRef: 'oracle:compute-usage:independent-1',
      secretUtf8: 'vdel-oracle-sim-secret',
      credentialId: 'cred:oracle:compute',
      expiresAt: '2027-01-01T00:00:00.000Z',
      revokedAt: null,
    }),
    Object.freeze({
      principalRef: VDEL_FIXTURE_CUSTOMER,
      secretUtf8: 'vdel-customer-sim-secret',
      credentialId: 'cred:customer:acme',
      expiresAt: '2027-01-01T00:00:00.000Z',
      revokedAt: null,
    }),
  ]);
}

export function vdelFixtureSpecification(): ContractualDeliverySpecification {
  return buildContractualDeliverySpecification({
    specificationId: 'spec:gpu-100h-usd2',
    agreementRef: VDEL_FIXTURE_AGREEMENT,
    responsibleProviderRef: VDEL_FIXTURE_PROVIDER,
    authorizedCustomerRef: VDEL_FIXTURE_CUSTOMER,
    productiveAssetRef: VDEL_FIXTURE_ASSET,
    requiredServiceId: 'compute:gpu-hour',
    contractedResourceQuantity: '100',
    measurementUnit: 'gpu_hour',
    performanceRequirements: Object.freeze([
      Object.freeze({
        metricId: 'utilization_ratio',
        minimumValue: '0.85',
        maximumValue: null,
        unit: 'ratio',
      }),
    ]),
    deliveryWindowStart: VDEL_FIXTURE_WINDOW_START,
    deliveryWindowEnd: VDEL_FIXTURE_WINDOW_END,
    requiredEvidenceSources: Object.freeze([
      'HARDWARE_BACKED_DEVICE_OBSERVATION',
      'APPROVED_ORACLE_OBSERVATION',
    ]),
    evidenceAssuranceThreshold: 'CORROBORATED',
    acceptanceCriteria: 'Independent corroborated metering for billed GPU-hours',
    partialFulfillment: Object.freeze({
      partialAllowed: true,
      minimumBillableQuantity: '1',
      roundingMode: 'EXACT',
    }),
    paymentConditions: Object.freeze({
      releaseMode: 'USAGE_BASED',
      requiresVerifiedDelivery: true,
      requiresCustomerMandate: true,
      requiresFinancialReservation: true,
      requiresInstitutionalApproval: false,
      aggregateBudgetCapMinor: '20000',
    }),
    disputeConditions: Object.freeze({
      escalationWindowHours: 72,
      independentReviewRequired: true,
      blocksPaymentRelease: true,
    }),
    applicablePolicyRef: 'policy:vdel-gpu-metered-v1',
    applicablePolicyCommitment: 'policy-commitment:vdel-gpu-v1',
    createdAt: VDEL_FIXTURE_NOW,
  });
}

export function vdelFixturePolicy() {
  return buildDeliveryEvidencePolicy({
    policyId: 'policy:vdel-gpu-metered-v1',
    requiredEvidenceSources: ['HARDWARE_BACKED_DEVICE_OBSERVATION', 'APPROVED_ORACLE_OBSERVATION'],
    requiredIndependentSourceParties: 2,
    minimumEvidenceFreshnessSeconds: 86400 * 7,
    permittedMeasurementToleranceRatio: '0.02',
    requiredSignatureKinds: ['HARDWARE_BACKED_DEVICE_OBSERVATION', 'APPROVED_ORACLE_OBSERVATION'],
    conflictResolutionRule: 'DISPUTE_ON_CONFLICT',
    partialDeliveryRule: 'PRO_RATA',
    manualReviewConditions: Object.freeze(['PERFORMANCE_THRESHOLD_FAIL', 'PROVIDER_ONLY_MAJORITY']),
  });
}

export const VDEL_FIXTURE_SCHEMA = VDEL_SCHEMA_VERSION;