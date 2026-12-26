/**
 * Live Capability Registry (ADR-0048).
 *
 * SunRey is a live architecture: real-world connectivity is switched on per
 * capability, at runtime, by deployment configuration. Nothing is live by
 * default and no capability goes live because of code alone.
 *
 * A capability is live only when all of these hold:
 *   1. It is declared here, with its owner, funds class and network hosts.
 *   2. Its status is ACTIVATABLE (customer-money capabilities need a licence
 *      reference recorded here first).
 *   3. The deployment lists it in SUNREY_LIVE_CAPABILITIES.
 *   4. The deployment names the person who authorized it in
 *      SUNREY_LIVE_AUTHORIZED_BY.
 *   5. The P11.7 activation state machine records the capability as ACTIVE.
 *
 * The compile-time LIVE_* flags in flags.ts remain the customer-platform
 * defaults; they are not how a capability goes live.
 *
 * `docs/architecture/live-capability-registry.json` mirrors this list for
 * the deployment-posture check; a test keeps the two identical.
 */

import {
  createCapabilityActivationStore,
  type CapabilityActivationRecord,
  type CapabilityActivationStore,
  isCapabilityActivationStateActive,
  productionCapabilityActivationStore,
} from './capability-activation-state-machine.ts';

const liveCapabilityActivationStoreByEnv = new WeakMap<LiveCapabilityEnv, CapabilityActivationStore>();

function activeCapabilityActivationRecord(capabilityId: string): CapabilityActivationRecord {
  return Object.freeze({
    capabilityId,
    state: 'ACTIVE',
    evidenceDigests: null,
    proposerId: null,
    approvals: Object.freeze([]),
    scheduledAtUtc: null,
    vetoApproverId: null,
    transitionCount: 0,
  });
}

/**
 * Binds an in-memory P11.7 ACTIVE store to a test env object so live-adapter unit
 * tests can arm capabilities without mutating the production activation store.
 * Pass the same env reference into transports and isLiveCapabilityActive calls.
 */
export function bindLiveCapabilityActivationStoreForTests(
  env: LiveCapabilityEnv,
  activeCapabilityIds: readonly string[],
): LiveCapabilityEnv {
  const initial: Record<string, CapabilityActivationRecord> = {};
  for (const capabilityId of activeCapabilityIds) {
    initial[capabilityId] = activeCapabilityActivationRecord(capabilityId);
  }
  liveCapabilityActivationStoreByEnv.set(env, createCapabilityActivationStore(initial));
  return env;
}

/** Reuse a bound activation store on another env object (e.g. after `{ ...base }` spreads). */
export function inheritTestLiveCapabilityActivationStore(
  targetEnv: LiveCapabilityEnv,
  sourceEnv: LiveCapabilityEnv,
): LiveCapabilityEnv {
  const store = liveCapabilityActivationStoreByEnv.get(sourceEnv);
  if (store) {
    liveCapabilityActivationStoreByEnv.set(targetEnv, store);
  }
  return targetEnv;
}

export function extendTestLiveCapabilityEnv(
  baseEnv: LiveCapabilityEnv,
  patch: LiveCapabilityEnv,
): LiveCapabilityEnv {
  return inheritTestLiveCapabilityActivationStore({ ...baseEnv, ...patch }, baseEnv);
}

function resolveActivationStore(
  env: LiveCapabilityEnv,
  options?: ResolveLiveCapabilitiesOptions,
): CapabilityActivationStore {
  if (options?.activationStore) {
    return options.activationStore;
  }
  const bound = liveCapabilityActivationStoreByEnv.get(env);
  if (bound) {
    return bound;
  }
  return productionCapabilityActivationStore;
}

export type LiveFundsClass = 'COMPANY_TREASURY' | 'CUSTOMER_FUNDS' | 'NO_FUNDS';

export type LiveCapabilityStatus = 'ACTIVATABLE' | 'LICENSE_REQUIRED';

export type LiveCapability = {
  readonly id: string;
  readonly owner: string;
  readonly description: string;
  readonly fundsClass: LiveFundsClass;
  readonly status: LiveCapabilityStatus;
  /** Licence or regulatory permission that makes a customer-money capability activatable. */
  readonly licenseReference: string | null;
  /** The only hosts the capability's live adapter may contact. */
  readonly networkHosts: readonly string[];
  /** The only source files allowed to make the capability's live network calls. */
  readonly adapterFiles: readonly string[];
  readonly adr: string;
};

export const LIVE_CAPABILITIES_ENV = 'SUNREY_LIVE_CAPABILITIES' as const;
export const LIVE_AUTHORIZED_BY_ENV = 'SUNREY_LIVE_AUTHORIZED_BY' as const;

export const LIVE_CAPABILITY_REGISTRY: readonly LiveCapability[] = Object.freeze([
  Object.freeze({
    id: 'ai.provider.internal_testing',
    owner: 'packages/ai-runtime',
    description:
      'HELIOS hosted AI providers (Anthropic / xAI) for company-treasury research inference. Advisory only.',
    fundsClass: 'COMPANY_TREASURY',
    status: 'ACTIVATABLE',
    licenseReference: null,
    networkHosts: Object.freeze(['api.anthropic.com', 'api.x.ai']),
    adapterFiles: Object.freeze([
      'packages/ai-runtime/src/providers/anthropic/live-transport.ts',
      'packages/ai-runtime/src/providers/xai-grok/live-transport.ts',
    ]),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'helios.venue.kraken_spot',
    owner: 'packages/platform/src/helios',
    description:
      'HELIOS trades the SunRey Technology Inc. Kraken Spot account (company funds, trade-only key, no withdrawals).',
    fundsClass: 'COMPANY_TREASURY',
    status: 'ACTIVATABLE',
    licenseReference: null,
    networkHosts: Object.freeze(['api.kraken.com']),
    adapterFiles: Object.freeze(['packages/platform/src/helios/venue-gateway/kraken/live-transport.ts']),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'helios.data.market',
    owner: 'packages/platform/src/helios/market-data',
    description:
      'HELIOS read-only market data (Alpaca equities/ETFs/crypto, Kraken public crypto OHLC, CoinGecko corroboration).',
    fundsClass: 'COMPANY_TREASURY',
    status: 'ACTIVATABLE',
    licenseReference: null,
    networkHosts: Object.freeze(['data.alpaca.markets', 'api.kraken.com', 'api.coingecko.com']),
    adapterFiles: Object.freeze([
      'packages/platform/src/helios/market-data/live/alpaca-client.ts',
      'packages/platform/src/helios/market-data/live/kraken-public-client.ts',
      'packages/platform/src/helios/market-data/live/coingecko-client.ts',
    ]),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'helios.data.public',
    owner: 'packages/platform/src/helios/feature-fabric',
    description:
      'HELIOS read-only ingestion of US public macro (FRED), SEC EDGAR fundamentals, and EIA energy reference data into the feature fabric (company treasury research; no customer data).',
    fundsClass: 'COMPANY_TREASURY',
    status: 'ACTIVATABLE',
    licenseReference: null,
    networkHosts: Object.freeze(['api.stlouisfed.org', 'data.sec.gov', 'www.sec.gov', 'api.eia.gov']),
    adapterFiles: Object.freeze([
      'packages/platform/src/helios/feature-fabric/public-data/live/fred-transport.ts',
      'packages/platform/src/helios/feature-fabric/public-data/live/sec-edgar-transport.ts',
      'packages/platform/src/helios/feature-fabric/public-data/live/eia-transport.ts',
    ]),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'helios.venue.alpaca_paper',
    owner: 'packages/platform/src/helios',
    description:
      'HELIOS company-treasury desk on Alpaca paper (company mandate, no customer funds).',
    fundsClass: 'COMPANY_TREASURY',
    status: 'ACTIVATABLE',
    licenseReference: null,
    networkHosts: Object.freeze(['paper-api.alpaca.markets', 'data.alpaca.markets']),
    adapterFiles: Object.freeze(['packages/platform/src/helios/venue-gateway/alpaca/paper-transport.ts']),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'helios.venue.alpaca_live',
    owner: 'packages/platform/src/helios',
    description:
      'HELIOS company-treasury desk on Alpaca live (SunRey Technology Inc. company funds; two-person mandate and paper record required).',
    fundsClass: 'COMPANY_TREASURY',
    status: 'ACTIVATABLE',
    licenseReference: null,
    networkHosts: Object.freeze(['api.alpaca.markets', 'data.alpaca.markets']),
    adapterFiles: Object.freeze(['packages/platform/src/helios/venue-gateway/alpaca/live-transport.ts']),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'helios.broker.alpaca_paper',
    owner: 'packages/platform/src/helios/investment-engine',
    description:
      'HELIOS Alpaca paper brokerage for mandated option-income and equity sleeves (simulator default in CI; live adapter capability-gated).',
    fundsClass: 'COMPANY_TREASURY',
    status: 'ACTIVATABLE',
    licenseReference: null,
    networkHosts: Object.freeze(['paper-api.alpaca.markets']),
    adapterFiles: Object.freeze([
      'packages/platform/src/helios/investment-engine/h1-1-alpaca/live-transport.ts',
    ]),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'treasury.payouts.nium',
    owner: 'packages/payments/src/providers/nium',
    description:
      'SunRey Technology Inc. pays its own funds to registered team members through Nium (company treasury, second-person approval).',
    fundsClass: 'COMPANY_TREASURY',
    status: 'ACTIVATABLE',
    licenseReference: null,
    networkHosts: Object.freeze(['gateway.nium.com', 'api.spend.nium.com']),
    adapterFiles: Object.freeze(['packages/payments/src/providers/nium/live-transport.ts']),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'treasury.payouts.airwallex',
    owner: 'packages/payments/src/providers/airwallex',
    description:
      'SunRey Technology Inc. pays its own funds to registered team members through Airwallex (company treasury, second-person approval).',
    fundsClass: 'COMPANY_TREASURY',
    status: 'ACTIVATABLE',
    licenseReference: null,
    networkHosts: Object.freeze(['api.sandbox.airwallex.com', 'api.airwallex.com']),
    adapterFiles: Object.freeze(['packages/payments/src/providers/airwallex/live-transport.ts']),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'customer.payments',
    owner: 'packages/payments',
    description: 'Live customer payments and money movement.',
    fundsClass: 'CUSTOMER_FUNDS',
    status: 'LICENSE_REQUIRED',
    licenseReference: null,
    networkHosts: Object.freeze([]),
    adapterFiles: Object.freeze([]),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'customer.banking_rails',
    owner: 'packages/payments',
    description: 'Live bank rails and customer deposit accounts.',
    fundsClass: 'CUSTOMER_FUNDS',
    status: 'LICENSE_REQUIRED',
    licenseReference: null,
    networkHosts: Object.freeze([]),
    adapterFiles: Object.freeze([]),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'customer.investment_execution',
    owner: 'packages/investments',
    description: 'Trading on behalf of customers.',
    fundsClass: 'CUSTOMER_FUNDS',
    status: 'LICENSE_REQUIRED',
    licenseReference: null,
    networkHosts: Object.freeze([]),
    adapterFiles: Object.freeze([]),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'customer.custody',
    owner: 'packages/custody',
    description: 'Holding customer digital assets.',
    fundsClass: 'CUSTOMER_FUNDS',
    status: 'LICENSE_REQUIRED',
    licenseReference: null,
    networkHosts: Object.freeze([]),
    adapterFiles: Object.freeze([]),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'customer.exchange',
    owner: 'packages/sunrey-exchange',
    description: 'Operating a live exchange for customers.',
    fundsClass: 'CUSTOMER_FUNDS',
    status: 'LICENSE_REQUIRED',
    licenseReference: null,
    networkHosts: Object.freeze([]),
    adapterFiles: Object.freeze([]),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'reybeam-offline-transfer',
    owner: 'packages/reybeam',
    description: 'ReyBeam offline peer money transfer (Wave 0: declared only; no live adapters).',
    fundsClass: 'CUSTOMER_FUNDS',
    status: 'LICENSE_REQUIRED',
    licenseReference: null,
    networkHosts: Object.freeze([]),
    adapterFiles: Object.freeze([]),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'reybeam-offline-messaging',
    owner: 'packages/reybeam',
    description: 'ReyBeam offline peer messaging (Wave 0: declared only; no live adapters).',
    fundsClass: 'NO_FUNDS',
    status: 'LICENSE_REQUIRED',
    licenseReference: null,
    networkHosts: Object.freeze([]),
    adapterFiles: Object.freeze([]),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'skyrey-native-asset-mainnet',
    owner: 'packages/sunrey-chain',
    description: 'SkyRey Coin mainnet native-asset issuance and transfer (Wave 0: declared only; no live adapters).',
    fundsClass: 'CUSTOMER_FUNDS',
    status: 'LICENSE_REQUIRED',
    licenseReference: null,
    networkHosts: Object.freeze([]),
    adapterFiles: Object.freeze([]),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'skyrey-exchange-live-trading',
    owner: 'packages/sunrey-exchange',
    description: 'Live SunRey Exchange trading of SkyRey and related native instruments (Wave 0: declared only).',
    fundsClass: 'CUSTOMER_FUNDS',
    status: 'LICENSE_REQUIRED',
    licenseReference: null,
    networkHosts: Object.freeze([]),
    adapterFiles: Object.freeze([]),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'skyrey-custody-live',
    owner: 'packages/custody',
    description: 'Live custody of SkyRey for customers (Wave 0: declared only; no live adapters).',
    fundsClass: 'CUSTOMER_FUNDS',
    status: 'LICENSE_REQUIRED',
    licenseReference: null,
    networkHosts: Object.freeze([]),
    adapterFiles: Object.freeze([]),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'skyrey-civic-source-connectors',
    owner: 'packages/sunrey-chain',
    description:
      'Read-only civic institutional public-record connectors for CIP (Wave 0: same funds class as helios.data.public; adapters not declared yet).',
    fundsClass: 'COMPANY_TREASURY',
    status: 'LICENSE_REQUIRED',
    licenseReference: null,
    networkHosts: Object.freeze([]),
    adapterFiles: Object.freeze([]),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'skyrey-integrity-api-paid-access',
    owner: 'packages/civic-integrity',
    description: 'Paid API access to Civic Integrity verification outputs (Wave 0: declared only; no live adapters).',
    fundsClass: 'CUSTOMER_FUNDS',
    status: 'LICENSE_REQUIRED',
    licenseReference: null,
    networkHosts: Object.freeze([]),
    adapterFiles: Object.freeze([]),
    adr: 'ADR-0048',
  }),
  Object.freeze({
    id: 'skyrey-testimony-vault',
    owner: 'packages/civic-integrity',
    description:
      'Threshold testimony vault: partner-encrypted firsthand testimony, 3-of-5 custodian key shares, hash-only anchoring (Wave 10: LICENSE_REQUIRED; not activatable without licence).',
    fundsClass: 'CUSTOMER_FUNDS',
    status: 'LICENSE_REQUIRED',
    licenseReference: null,
    networkHosts: Object.freeze([]),
    adapterFiles: Object.freeze([]),
    adr: 'ADR-0048',
  }),
]);

export type LiveCapabilityRefusalReason =
  | 'UNREGISTERED'
  | 'LICENSE_REQUIRED'
  | 'AUTHORIZATION_MARKER_MISSING'
  | 'ACTIVATION_STATE_MACHINE_INACTIVE';

export type LiveCapabilityResolution = {
  readonly active: ReadonlySet<string>;
  readonly refused: readonly { readonly id: string; readonly reason: LiveCapabilityRefusalReason }[];
  readonly authorizedBy: string | null;
};

export type LiveCapabilityEnv = Readonly<Record<string, string | undefined>>;

export function findLiveCapability(id: string): LiveCapability | null {
  return LIVE_CAPABILITY_REGISTRY.find((c) => c.id === id) ?? null;
}

/** Why a declared capability cannot be activated by configuration, or null if it can. */
export function liveCapabilityBlocker(capability: LiveCapability): LiveCapabilityRefusalReason | null {
  if (capability.status === 'LICENSE_REQUIRED' || (capability.fundsClass === 'CUSTOMER_FUNDS' && !capability.licenseReference)) {
    return 'LICENSE_REQUIRED';
  }
  return null;
}

export type ResolveLiveCapabilitiesOptions = {
  readonly activationStore?: CapabilityActivationStore;
};

export function resolveLiveCapabilities(
  env: LiveCapabilityEnv = process.env,
  options?: ResolveLiveCapabilitiesOptions,
): LiveCapabilityResolution {
  const activationStore = resolveActivationStore(env, options);
  const requested = (env[LIVE_CAPABILITIES_ENV] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const authorizedBy = (env[LIVE_AUTHORIZED_BY_ENV] ?? '').trim();
  const active = new Set<string>();
  const refused: { id: string; reason: LiveCapabilityRefusalReason }[] = [];

  for (const id of new Set(requested)) {
    const capability = findLiveCapability(id);
    if (!capability) {
      refused.push({ id, reason: 'UNREGISTERED' });
      continue;
    }
    const blocker = liveCapabilityBlocker(capability);
    if (blocker) {
      refused.push({ id, reason: blocker });
      continue;
    }
    if (authorizedBy.length === 0) {
      refused.push({ id, reason: 'AUTHORIZATION_MARKER_MISSING' });
      continue;
    }
    if (!isCapabilityActivationStateActive(id, activationStore)) {
      refused.push({ id, reason: 'ACTIVATION_STATE_MACHINE_INACTIVE' });
      continue;
    }
    active.add(id);
  }

  return Object.freeze({
    active,
    refused: Object.freeze(refused.map((r) => Object.freeze(r))),
    authorizedBy: authorizedBy.length > 0 ? authorizedBy : null,
  });
}

export function isLiveCapabilityActive(
  id: string,
  env: LiveCapabilityEnv = process.env,
  options?: ResolveLiveCapabilitiesOptions,
): boolean {
  return resolveLiveCapabilities(env, options).active.has(id);
}

export function assertLiveCapabilityActive(
  id: string,
  env: LiveCapabilityEnv = process.env,
  options?: ResolveLiveCapabilitiesOptions,
): void {
  const resolution = resolveLiveCapabilities(env, options);
  if (resolution.active.has(id)) return;
  const refusal = resolution.refused.find((r) => r.id === id);
  throw new Error(
    `live capability ${id} is not active${refusal ? ` (${refusal.reason})` : ` (not listed in ${LIVE_CAPABILITIES_ENV})`}`,
  );
}
