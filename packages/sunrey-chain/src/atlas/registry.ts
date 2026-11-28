/**
 * Institutional registry — tenant-scoped institution records and manifests.
 */

import { asLegalEntityId } from '../../../domain/src/legal-entity.ts';
import type { SecretReference } from '../../../security/src/secrets.ts';
import {
  ATLAS_LIVE_CONNECTIVITY_ENABLED,
  ATLAS_SCHEMA_VERSION,
  INSTITUTION_FINANCIAL_CAPABILITIES,
  type AtlasResult,
  type InstitutionActivationPolicy,
  type InstitutionCapabilityManifest,
  type InstitutionEndpointRef,
  type InstitutionFinancialCapability,
  type InstitutionRegistryRecord,
  type InstitutionSettlementConfiguration,
  atlasErr,
  atlasOk,
} from './types.ts';

export type RegisterInstitutionInput = {
  readonly institutionId: string;
  readonly legalEntityId: string;
  readonly displayName: string;
  readonly classification: InstitutionRegistryRecord['classification'];
  readonly jurisdiction: InstitutionRegistryRecord['jurisdiction'];
  readonly regulatoryStatusRefs: readonly string[];
  readonly supportedCurrencies: readonly string[];
  readonly permittedCapabilities: readonly InstitutionFinancialCapability[];
  readonly approvedEndpoints: readonly InstitutionEndpointRef[];
  readonly credentialReferences: readonly SecretReference[];
  readonly settlementConfiguration: InstitutionSettlementConfiguration;
  readonly adapterBindingId: string;
  readonly nowUtc: string;
};

function defaultActivationPolicy(): InstitutionActivationPolicy {
  return Object.freeze({
    liveCapabilitiesPermitted: false,
    requiresSecurityQualification: true,
    requiresManualReview: true,
    maxSimulationConcurrentConnections: 4,
  });
}

function buildManifest(institutionId: string, capabilities: readonly InstitutionFinancialCapability[], nowUtc: string): InstitutionCapabilityManifest {
  const map = {} as Record<InstitutionFinancialCapability, { readonly enabled: boolean; readonly availability: 'AVAILABLE' | 'UNSUPPORTED' }>;
  for (const cap of INSTITUTION_FINANCIAL_CAPABILITIES) {
    const enabled = capabilities.includes(cap);
    map[cap] = Object.freeze({
      enabled,
      availability: enabled ? 'AVAILABLE' : 'UNSUPPORTED',
    });
  }
  return Object.freeze({
    manifestId: `manifest:${institutionId}:v1`,
    institutionId,
    schemaVersion: ATLAS_SCHEMA_VERSION,
    capabilities: Object.freeze(map),
    issuedAtUtc: nowUtc,
  });
}

export class InstitutionalRegistry {
  readonly #records = new Map<string, InstitutionRegistryRecord>();
  readonly #manifests = new Map<string, InstitutionCapabilityManifest>();

  register(input: RegisterInstitutionInput, correlationId: string): AtlasResult<InstitutionRegistryRecord> {
    if (this.#records.has(input.institutionId)) {
      return atlasErr('VALIDATION_FAILED', 'institution already registered', correlationId);
    }
    if (input.credentialReferences.some((ref) => !ref.href.startsWith('secret://'))) {
      return atlasErr('INVALID_CREDENTIAL_REFERENCE', 'credential must be a secret reference', correlationId);
    }
    const manifest = buildManifest(input.institutionId, input.permittedCapabilities, input.nowUtc);
    const record: InstitutionRegistryRecord = Object.freeze({
      institutionId: input.institutionId,
      legalEntityId: asLegalEntityId(input.legalEntityId),
      displayName: input.displayName,
      classification: input.classification,
      jurisdiction: input.jurisdiction,
      regulatoryStatusRefs: Object.freeze([...input.regulatoryStatusRefs]),
      supportedCurrencies: Object.freeze([...input.supportedCurrencies]),
      permittedCapabilities: Object.freeze([...input.permittedCapabilities]),
      approvedEndpoints: Object.freeze(input.approvedEndpoints.map((e) => Object.freeze({ ...e }))),
      credentialReferences: Object.freeze([...input.credentialReferences]),
      operationalStatus: 'ONBOARDING',
      securityQualificationStatus: 'NOT_STARTED',
      settlementConfiguration: Object.freeze({ ...input.settlementConfiguration }),
      activationPolicy: defaultActivationPolicy(),
      capabilityManifestId: manifest.manifestId,
      adapterBindingId: input.adapterBindingId,
      createdAtUtc: input.nowUtc,
      updatedAtUtc: input.nowUtc,
      revision: 1,
    });
    this.#records.set(input.institutionId, record);
    this.#manifests.set(input.institutionId, manifest);
    return atlasOk(record, correlationId);
  }

  get(institutionId: string): InstitutionRegistryRecord | null {
    return this.#records.get(institutionId) ?? null;
  }

  list(): readonly InstitutionRegistryRecord[] {
    return Object.freeze([...this.#records.values()]);
  }

  getManifest(institutionId: string): InstitutionCapabilityManifest | null {
    return this.#manifests.get(institutionId) ?? null;
  }

  qualifyForSimulation(
    institutionId: string,
    nowUtc: string,
    correlationId: string,
  ): AtlasResult<InstitutionRegistryRecord> {
    const existing = this.#records.get(institutionId);
    if (!existing) {
      return atlasErr('INSTITUTION_NOT_FOUND', 'institution is not registered', correlationId);
    }
    if (ATLAS_LIVE_CONNECTIVITY_ENABLED) {
      return atlasErr('LIVE_ACTIVATION_FORBIDDEN', 'live institution activation is forbidden', correlationId);
    }
    const next: InstitutionRegistryRecord = Object.freeze({
      ...existing,
      operationalStatus: 'SIMULATION_ACTIVE',
      securityQualificationStatus: 'QUALIFIED_SIMULATION',
      updatedAtUtc: nowUtc,
      revision: existing.revision + 1,
    });
    this.#records.set(institutionId, next);
    return atlasOk(next, correlationId);
  }

  suspend(institutionId: string, nowUtc: string, correlationId: string): AtlasResult<InstitutionRegistryRecord> {
    const existing = this.#records.get(institutionId);
    if (!existing) {
      return atlasErr('INSTITUTION_NOT_FOUND', 'institution is not registered', correlationId);
    }
    const next: InstitutionRegistryRecord = Object.freeze({
      ...existing,
      operationalStatus: 'SUSPENDED',
      updatedAtUtc: nowUtc,
      revision: existing.revision + 1,
    });
    this.#records.set(institutionId, next);
    return atlasOk(next, correlationId);
  }
}