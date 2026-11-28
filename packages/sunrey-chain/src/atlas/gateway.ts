/**
 * ATLAS Institutional Integration Gateway facade.
 */

import type { Clock } from '../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../evidence/src/vault.ts';
import type { InstitutionalBankingAdapter } from './adapter.ts';
import { sealInstitutionGatewayEvidence } from './evidence.ts';
import { InstitutionalRegistry, type RegisterInstitutionInput } from './registry.ts';
import { AtlasReliabilityGuard } from './reliability.ts';
import {
  ATLAS_LIVE_CONNECTIVITY_ENABLED,
  ATLAS_PRODUCTION_ACTIVE,
  type AtlasResult,
  type InstitutionAccountRef,
  type InstitutionRegistryRecord,
  type InstitutionTenantContext,
  atlasErr,
} from './types.ts';

export type AtlasGatewayOptions = {
  readonly registry?: InstitutionalRegistry;
  readonly reliability?: AtlasReliabilityGuard;
  readonly vault?: EvidenceVault;
  readonly clock?: Clock;
};

export class AtlasInstitutionalGateway {
  readonly #registry: InstitutionalRegistry;
  readonly #adapters = new Map<string, InstitutionalBankingAdapter>();
  readonly #reliability: AtlasReliabilityGuard;
  readonly #vault: EvidenceVault | undefined;
  readonly #clock: Clock | undefined;
  readonly liveConnectivityEnabled = ATLAS_LIVE_CONNECTIVITY_ENABLED;
  readonly productionActive = ATLAS_PRODUCTION_ACTIVE;
  readonly canMutateCanonicalLedger = false as const;
  readonly canIssueExecutionAuthority = false as const;

  constructor(options: AtlasGatewayOptions = {}) {
    this.#registry = options.registry ?? new InstitutionalRegistry();
    this.#reliability = options.reliability ?? new AtlasReliabilityGuard();
    this.#vault = options.vault;
    this.#clock = options.clock;
  }

  registry(): InstitutionalRegistry {
    return this.#registry;
  }

  bindAdapter(adapter: InstitutionalBankingAdapter): void {
    this.#adapters.set(adapter.institutionId, adapter);
  }

  onboardInstitution(input: RegisterInstitutionInput, correlationId: string): AtlasResult<InstitutionRegistryRecord> {
    if (this.liveConnectivityEnabled) {
      return atlasErr('LIVE_ACTIVATION_FORBIDDEN', 'live institution onboarding is forbidden', correlationId);
    }
    const registered = this.#registry.register(input, correlationId);
    if (!registered.ok) {
      return registered;
    }
    this.#seal('INSTITUTION_ONBOARDED', registered.value.institutionId, correlationId, {
      operationalStatus: registered.value.operationalStatus,
      liveCapabilitiesPermitted: registered.value.activationPolicy.liveCapabilitiesPermitted,
    });
    return registered;
  }

  qualifyInstitution(institutionId: string, correlationId: string): AtlasResult<InstitutionRegistryRecord> {
    const nowUtc = this.#clock?.now() ?? new Date().toISOString();
    const qualified = this.#registry.qualifyForSimulation(institutionId, nowUtc, correlationId);
    if (qualified.ok) {
      this.#seal('INSTITUTION_QUALIFIED_SIMULATION', institutionId, correlationId, {
        operationalStatus: qualified.value.operationalStatus,
      });
    }
    return qualified;
  }

  private adapterFor(institutionId: string): InstitutionalBankingAdapter | null {
    return this.#adapters.get(institutionId) ?? null;
  }

  private ensureActive(
    institutionId: string,
    capability: InstitutionRegistryRecord['permittedCapabilities'][number],
    correlationId: string,
  ): AtlasResult<InstitutionRegistryRecord> {
    const record = this.#registry.get(institutionId);
    if (!record) {
      return atlasErr('INSTITUTION_NOT_FOUND', 'institution is not registered', correlationId);
    }
    if (record.operationalStatus !== 'SIMULATION_ACTIVE') {
      return atlasErr('CAPABILITY_NOT_PERMITTED', 'institution is not simulation-active', correlationId);
    }
    if (!record.permittedCapabilities.includes(capability)) {
      return atlasErr('CAPABILITY_NOT_PERMITTED', `capability ${capability} is not permitted`, correlationId);
    }
    return { ok: true, value: record, correlationId };
  }

  private tenant(institutionId: string, correlationId: string, idempotencyKey?: string): InstitutionTenantContext {
    if (idempotencyKey) {
      return Object.freeze({ institutionId, correlationId, idempotencyKey });
    }
    return Object.freeze({ institutionId, correlationId });
  }

  private assertAccountScope(
    institutionId: string,
    ref: InstitutionAccountRef,
    correlationId: string,
  ): AtlasResult<never> | null {
    if (ref.institutionId !== institutionId) {
      return atlasErr('TENANT_ISOLATION_VIOLATION', 'account is outside institution tenant', correlationId);
    }
    return null;
  }

  async getAccountState(
    institutionId: string,
    ref: InstitutionAccountRef,
    correlationId: string,
  ): Promise<AtlasResult<import('./types.ts').InstitutionAccountState>> {
    const scope = this.assertAccountScope(institutionId, ref, correlationId);
    if (scope) return scope;
    const active = this.ensureActive(institutionId, 'ACCOUNT_INFORMATION', correlationId);
    if (!active.ok) return active;
    const adapter = this.adapterFor(institutionId);
    if (!adapter) {
      return atlasErr('PROVIDER_UNAVAILABLE', 'institution adapter is not bound', correlationId);
    }
    return this.#reliability.invoke(
      { institutionId, correlationId, operation: 'GET_ACCOUNT_STATE' },
      () => adapter.getAccountState(this.tenant(institutionId, correlationId), ref),
    );
  }

  async getAvailableBalance(
    institutionId: string,
    ref: InstitutionAccountRef,
    correlationId: string,
  ): Promise<AtlasResult<import('./types.ts').InstitutionBalanceSnapshot>> {
    const scope = this.assertAccountScope(institutionId, ref, correlationId);
    if (scope) return scope;
    const active = this.ensureActive(institutionId, 'BALANCE_INFORMATION', correlationId);
    if (!active.ok) return active;
    const adapter = this.adapterFor(institutionId);
    if (!adapter) {
      return atlasErr('PROVIDER_UNAVAILABLE', 'institution adapter is not bound', correlationId);
    }
    const result = await this.#reliability.invoke(
      { institutionId, correlationId, operation: 'GET_AVAILABLE_BALANCE' },
      () => adapter.getAvailableBalance(this.tenant(institutionId, correlationId), ref),
    );
    if (result.ok) {
      this.#seal('INSTITUTION_BALANCE_READ', institutionId, correlationId, {
        accountId: ref.accountId,
        currency: ref.currency,
        asOfUtc: result.value.asOfUtc,
      });
    }
    return result;
  }

  async getInstitutionHealth(
    institutionId: string,
    correlationId: string,
  ): Promise<AtlasResult<import('./types.ts').InstitutionHealthAndCapabilityInfo>> {
    const adapter = this.adapterFor(institutionId);
    if (!adapter) {
      return atlasErr('PROVIDER_UNAVAILABLE', 'institution adapter is not bound', correlationId);
    }
    return this.#reliability.invoke(
      { institutionId, correlationId, operation: 'GET_HEALTH' },
      () => adapter.retrieveInstitutionHealthAndCapabilityInfo(this.tenant(institutionId, correlationId)),
    );
  }

  async submitAuthorizedPayment(
    institutionId: string,
    submission: import('./types.ts').InstitutionAuthorizedPaymentSubmission,
    correlationId: string,
    idempotencyKey: string,
  ): Promise<AtlasResult<import('./types.ts').InstitutionPaymentStatus>> {
    const scope = this.assertAccountScope(institutionId, submission.ref, correlationId);
    if (scope) return scope;
    const active = this.ensureActive(institutionId, 'PAYMENT_INITIATION', correlationId);
    if (!active.ok) return active;
    const adapter = this.adapterFor(institutionId);
    if (!adapter) {
      return atlasErr('PROVIDER_UNAVAILABLE', 'institution adapter is not bound', correlationId);
    }
    return this.#reliability.invoke(
      { institutionId, correlationId, idempotencyKey, operation: 'SUBMIT_PAYMENT' },
      () =>
        adapter.submitIndependentlyAuthorizedPayment(this.tenant(institutionId, correlationId, idempotencyKey), submission),
    );
  }

  #seal(operation: string, institutionId: string, correlationId: string, detail: Record<string, unknown>): void {
    if (!this.#vault || !this.#clock) {
      return;
    }
    sealInstitutionGatewayEvidence(this.#vault, this.#clock, {
      institutionId,
      operation,
      correlationId,
      providerObjectId: null,
      rawStatus: 'SIMULATION',
      payloadDigest: JSON.stringify(detail),
    });
  }
}