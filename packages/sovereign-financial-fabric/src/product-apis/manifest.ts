/**
 * Canonical ProductCapabilityManifest for SFF3.0 product surfaces.
 */

import { ENVIRONMENT, LIVE_CONNECTIVITY_ENABLED } from '@solstice/config';
import type { UserFacingFinancialStatus } from './financial-status.ts';
import { SFF3_054_REFERENCE } from './posture.ts';

export type ImplementationStatus = 'IMPLEMENTED' | 'PARTIAL' | 'BLOCKED' | 'NOT_STARTED';
export type RuntimeAvailability = 'AVAILABLE_SIMULATION' | 'SANDBOX_QUALIFIED' | 'DISABLED' | 'NOT_AVAILABLE';
export type SandboxStatus = 'SIMULATION' | 'SANDBOX_DEMO' | 'NONE';
export type ProductionActivationStatus = 'INACTIVE' | 'AUTHORIZED_CANDIDATE' | 'BLOCKED';

export type ProductCapabilityManifestEntry = {
  readonly capabilityId: string;
  readonly family: 'ATLAS' | 'PRISM' | 'NEXUS' | 'HELIOS' | 'PLATFORM';
  readonly implementationStatus: ImplementationStatus;
  readonly runtimeAvailability: RuntimeAvailability;
  readonly supportedJurisdictions: readonly string[];
  readonly requiredUserEligibility: readonly string[];
  readonly requiredProvider: string | null;
  readonly sandboxStatus: SandboxStatus;
  readonly productionActivationStatus: ProductionActivationStatus;
  readonly requiredPermissions: readonly string[];
  readonly disabledReason: string | null;
  readonly limitations: readonly string[];
  readonly consumerBffPath: string | null;
  readonly platformApiPath: string | null;
};

export type ProductCapabilityManifest = {
  readonly schema: 'sunrey.sff3.product-capability-manifest.v1';
  readonly reference: typeof SFF3_054_REFERENCE;
  readonly generatedAt: string;
  readonly environment: typeof ENVIRONMENT;
  readonly productionActive: false;
  readonly liveConnectivityEnabled: typeof LIVE_CONNECTIVITY_ENABLED;
  readonly financialStatusTaxonomy: readonly UserFacingFinancialStatus[];
  readonly capabilities: readonly ProductCapabilityManifestEntry[];
};

function entry(
  partial: Omit<ProductCapabilityManifestEntry, 'disabledReason' | 'limitations'> & {
    readonly disabledReason?: string | null;
    readonly limitations?: readonly string[];
  },
): ProductCapabilityManifestEntry {
  const enabled = partial.runtimeAvailability !== 'DISABLED' && partial.runtimeAvailability !== 'NOT_AVAILABLE';
  return Object.freeze({
    ...partial,
    disabledReason: enabled ? null : (partial.disabledReason ?? 'Capability not available in current environment'),
    limitations: Object.freeze(partial.limitations ?? (ENVIRONMENT === 'simulation' ? ['SIMULATION_ONLY'] : [])),
  });
}

const SIM_JURISDICTIONS = Object.freeze(['GB', 'US', 'EU_UNSCOPED_SIM'] as const);

export function buildProductCapabilityManifest(nowUtc: string): ProductCapabilityManifest {
  const capabilities: ProductCapabilityManifestEntry[] = [
    entry({
      capabilityId: 'atlas.institution.onboarding',
      family: 'ATLAS',
      implementationStatus: 'IMPLEMENTED',
      runtimeAvailability: 'AVAILABLE_SIMULATION',
      supportedJurisdictions: SIM_JURISDICTIONS,
      requiredUserEligibility: ['INSTITUTION_OPERATOR'],
      requiredProvider: null,
      sandboxStatus: 'SANDBOX_DEMO',
      productionActivationStatus: 'INACTIVE',
      requiredPermissions: ['ATLAS_INSTITUTION_READ'],
      consumerBffPath: null,
      platformApiPath: '/api/v1/atlas/capabilities',
    }),
    entry({
      capabilityId: 'atlas.settlement.request',
      family: 'ATLAS',
      implementationStatus: 'IMPLEMENTED',
      runtimeAvailability: 'AVAILABLE_SIMULATION',
      supportedJurisdictions: SIM_JURISDICTIONS,
      requiredUserEligibility: ['INSTITUTION_OPERATOR'],
      requiredProvider: 'SANDBOX_ATLAS_GATEWAY',
      sandboxStatus: 'SANDBOX_DEMO',
      productionActivationStatus: 'INACTIVE',
      requiredPermissions: ['ATLAS_SETTLEMENT_REQUEST'],
      consumerBffPath: null,
      platformApiPath: '/api/v1/atlas/institutions/{institutionId}/settlements',
    }),
    entry({
      capabilityId: 'prism.consumer.onramp',
      family: 'PRISM',
      implementationStatus: 'IMPLEMENTED',
      runtimeAvailability: 'AVAILABLE_SIMULATION',
      supportedJurisdictions: SIM_JURISDICTIONS,
      requiredUserEligibility: ['VERIFIED_CUSTOMER'],
      requiredProvider: 'SIMULATED_FX',
      sandboxStatus: 'SIMULATION',
      productionActivationStatus: 'INACTIVE',
      requiredPermissions: ['NATIVE_ASSET_PURCHASE'],
      consumerBffPath: '/api/v1/onramp/purchases',
      platformApiPath: null,
    }),
    entry({
      capabilityId: 'prism.consumer.offramp',
      family: 'PRISM',
      implementationStatus: 'IMPLEMENTED',
      runtimeAvailability: 'AVAILABLE_SIMULATION',
      supportedJurisdictions: SIM_JURISDICTIONS,
      requiredUserEligibility: ['VERIFIED_CUSTOMER'],
      requiredProvider: 'ALPHA_EXCHANGE_SIM',
      sandboxStatus: 'SIMULATION',
      productionActivationStatus: 'INACTIVE',
      requiredPermissions: ['NATIVE_ASSET_SALE', 'FIAT_WITHDRAWAL'],
      consumerBffPath: '/api/v1/offramp/sales',
      platformApiPath: null,
    }),
    entry({
      capabilityId: 'prism.enterprise.merchant',
      family: 'PRISM',
      implementationStatus: 'IMPLEMENTED',
      runtimeAvailability: 'AVAILABLE_SIMULATION',
      supportedJurisdictions: SIM_JURISDICTIONS,
      requiredUserEligibility: ['MERCHANT_OPERATOR'],
      requiredProvider: 'PRISM_METL_SIM',
      sandboxStatus: 'SANDBOX_DEMO',
      productionActivationStatus: 'INACTIVE',
      requiredPermissions: ['MERCHANT_SETTLEMENT_READ'],
      consumerBffPath: null,
      platformApiPath: '/api/v1/prism/enterprise/merchants',
    }),
    entry({
      capabilityId: 'nexus.communication.identity',
      family: 'NEXUS',
      implementationStatus: 'IMPLEMENTED',
      runtimeAvailability: 'AVAILABLE_SIMULATION',
      supportedJurisdictions: SIM_JURISDICTIONS,
      requiredUserEligibility: ['VERIFIED_CUSTOMER'],
      requiredProvider: null,
      sandboxStatus: 'SIMULATION',
      productionActivationStatus: 'INACTIVE',
      requiredPermissions: ['NEXUS_IDENTITY_READ'],
      consumerBffPath: '/api/v1/nexus/identity',
      platformApiPath: '/api/v1/nexus/inbox/capabilities',
    }),
    entry({
      capabilityId: 'nexus.encrypted.messaging',
      family: 'NEXUS',
      implementationStatus: 'IMPLEMENTED',
      runtimeAvailability: 'AVAILABLE_SIMULATION',
      supportedJurisdictions: SIM_JURISDICTIONS,
      requiredUserEligibility: ['VERIFIED_CUSTOMER'],
      requiredProvider: 'NEXUS_RELAY_SIM',
      sandboxStatus: 'SIMULATION',
      productionActivationStatus: 'INACTIVE',
      requiredPermissions: ['NEXUS_MESSAGE_SYNC'],
      consumerBffPath: '/api/v1/nexus/conversations/{id}/sync-metadata',
      platformApiPath: '/api/v1/nexus/inbox/{inboxId}/sync',
      limitations: ['CIPHERTEXT_ONLY_THROUGH_BFF', 'NO_PLAINTEXT_ON_BFF'],
    }),
    entry({
      capabilityId: 'nexus.developer.productive-capacity',
      family: 'NEXUS',
      implementationStatus: 'IMPLEMENTED',
      runtimeAvailability: 'SANDBOX_QUALIFIED',
      supportedJurisdictions: SIM_JURISDICTIONS,
      requiredUserEligibility: ['DEVELOPER_CREDENTIAL'],
      requiredProvider: null,
      sandboxStatus: 'SANDBOX_DEMO',
      productionActivationStatus: 'INACTIVE',
      requiredPermissions: ['CAPACITY_OFFER_PUBLISH', 'CAPACITY_RESERVE'],
      consumerBffPath: null,
      platformApiPath: '/api/v1/nexus/developer/capacity/offers',
    }),
    entry({
      capabilityId: 'helios.financial.intelligence',
      family: 'HELIOS',
      implementationStatus: 'PARTIAL',
      runtimeAvailability: 'AVAILABLE_SIMULATION',
      supportedJurisdictions: SIM_JURISDICTIONS,
      requiredUserEligibility: ['VERIFIED_CUSTOMER'],
      requiredProvider: 'HELIOS_ADVISORY_SIM',
      sandboxStatus: 'SIMULATION',
      productionActivationStatus: 'INACTIVE',
      requiredPermissions: ['AGENT_ADVISORY_READ'],
      consumerBffPath: '/api/v1/helios/intelligence',
      platformApiPath: '/api/v1/prism/metl/helios/advisory',
      limitations: ['ADVISORY_ONLY', 'NO_EXECUTION_AUTHORITY'],
    }),
    entry({
      capabilityId: 'helios.agent.mandates',
      family: 'HELIOS',
      implementationStatus: 'IMPLEMENTED',
      runtimeAvailability: 'AVAILABLE_SIMULATION',
      supportedJurisdictions: SIM_JURISDICTIONS,
      requiredUserEligibility: ['VERIFIED_CUSTOMER'],
      requiredProvider: null,
      sandboxStatus: 'SIMULATION',
      productionActivationStatus: 'INACTIVE',
      requiredPermissions: ['AGENT_MANDATE_MANAGE'],
      consumerBffPath: '/api/v1/agents/{id}/mandates',
      platformApiPath: null,
    }),
    entry({
      capabilityId: 'platform.product.capability-discovery',
      family: 'PLATFORM',
      implementationStatus: 'IMPLEMENTED',
      runtimeAvailability: 'AVAILABLE_SIMULATION',
      supportedJurisdictions: SIM_JURISDICTIONS,
      requiredUserEligibility: [],
      requiredProvider: null,
      sandboxStatus: 'SIMULATION',
      productionActivationStatus: 'INACTIVE',
      requiredPermissions: [],
      consumerBffPath: '/api/v1/product/capabilities',
      platformApiPath: '/api/v1/product/capabilities',
    }),
    entry({
      capabilityId: 'platform.administrative.controls',
      family: 'PLATFORM',
      implementationStatus: 'IMPLEMENTED',
      runtimeAvailability: 'AVAILABLE_SIMULATION',
      supportedJurisdictions: SIM_JURISDICTIONS,
      requiredUserEligibility: ['GOVERNANCE_OPERATOR'],
      requiredProvider: null,
      sandboxStatus: 'SANDBOX_DEMO',
      productionActivationStatus: 'INACTIVE',
      requiredPermissions: ['GOVERNANCE_ADMIN'],
      consumerBffPath: null,
      platformApiPath: '/api/v1/admin/capabilities',
      limitations: ['DUAL_APPROVAL_WHERE_REQUIRED', 'NO_PRODUCTION_ACTIVATION_VIA_API'],
    }),
  ];

  return Object.freeze({
    schema: 'sunrey.sff3.product-capability-manifest.v1',
    reference: SFF3_054_REFERENCE,
    generatedAt: nowUtc,
    environment: ENVIRONMENT,
    productionActive: false,
    liveConnectivityEnabled: LIVE_CONNECTIVITY_ENABLED,
    financialStatusTaxonomy: Object.freeze([
      'INDICATIVE_QUOTATION',
      'EXECUTABLE_QUOTATION',
      'PENDING_FUNDING',
      'AVAILABLE_BALANCE',
      'RESERVED_BALANCE',
      'PENDING_SETTLEMENT',
      'PARTIALLY_SETTLED',
      'COMPLETED_SETTLEMENT',
      'RECONCILIATION_PENDING',
      'DISPUTED_TRANSACTION',
      'REFUNDED_TRANSACTION',
      'RESTRICTED_CAPABILITY',
    ] as const),
    capabilities: Object.freeze(capabilities),
  });
}

export function capabilityById(
  manifest: ProductCapabilityManifest,
  capabilityId: string,
): ProductCapabilityManifestEntry | undefined {
  return manifest.capabilities.find((row) => row.capabilityId === capabilityId);
}