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
 *   4. The deployment names its operator in SUNREY_LIVE_AUTHORIZED_BY.
 *   5. Automated activation (ADR-0059, automated-activation.ts) verifies the
 *      deployment: a build of the release branch with a full commit id, not a
 *      pull-request preview, and no SUNREY_LIVE_KILL_SWITCH entry covering it.
 *      There is no human approval step and no injectable activation store.
 *
 * The compile-time LIVE_* flags in flags.ts remain the customer-platform
 * defaults; they are not how a capability goes live.
 *
 * `docs/architecture/live-capability-registry.json` mirrors this list for
 * the deployment-posture check; a test keeps the two identical.
 */

import { evaluateActivation, type ActivationVerdict } from './automated-activation.ts';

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
    id: 'world.data.public',
    owner: 'packages/sunrey-chain/src/world-data',
    description:
      'Read-only collection of public open data from the official publishers in the world-data catalog for anchoring on SunRey Testnet-2. No credentials, no personal data, no funds; anchors never affect a coin.',
    fundsClass: 'NO_FUNDS',
    status: 'ACTIVATABLE',
    licenseReference: null,
    networkHosts: Object.freeze([
      'api.worldbank.org',
      'earthquake.usgs.gov',
      'eonet.gsfc.nasa.gov',
      'api.carbonintensity.org.uk',
      'data.elexon.co.uk',
      'api.fiscaldata.treasury.gov',
      'api.usaspending.gov',
      'www.federalregister.gov',
      'www.contractsfinder.service.gov.uk',
      'api.energidataservice.dk',
      'odre.opendatasoft.com',
      'opendata.elia.be',
      'biapi.nve.no',
      'environment.data.gov.uk',
      'hubeau.eaufrance.fr',
      'www.pegelonline.wsv.de',
      'api.tidesandcurrents.noaa.gov',
      'services.swpc.noaa.gov',
      'api.weather.gov',
      'opendataapi.dmi.dk',
      'api-open.data.gov.sg',
      'power.larc.nasa.gov',
      'webservices.ingv.it',
      'rdsa.knmi.nl',
      'geofon.gfz.de',
      'waterservices.usgs.gov',
      'aviationweather.gov',
      'ssd-api.jpl.nasa.gov',
      'data.bts.gov',
      'apis.datos.gob.ar',
      'api.bcb.gov.br',
      'bank.gov.ua',
      'markets.newyorkfed.org',
      'api.riksbank.se',
      'api.gbif.org',
      'ec.europa.eu',
      'data.ssb.no',
      'opendata.cbs.nl',
      'www150.statcan.gc.ca',
      'api.data.gov.my',
      'dashboard.e-stat.go.jp',
      'api.bls.gov',
      'data.cdc.gov',
      'api.ukhsa-dashboard.data.gov.uk',
      'api.unhcr.org',
      'wikimedia.org',
      'eutils.ncbi.nlm.nih.gov',
      'api.crossref.org',
      'api.datacite.org',
      'api.openalex.org',
      'api.archives-ouvertes.fr',
      'archive.org',
      'clinicaltrials.gov',
      'api.fda.gov',
      'data.sf.gov',
      'data.seattle.gov',
      'data.austintexas.gov',
      'data.colorado.gov',
      'data.calgary.ca',
      'data.edmonton.ca',
      'data.winnipeg.ca',
      'open.canada.ca',
      'ckan.publishing.service.gov.uk',
      'data.gov.ie',
      'ckan.govdata.de',
      'ckan.opendata.swiss',
      'catalogue.data.govt.nz',
      'data.gov.lv',
      'data.gov.ua',
      'data.gov.il',
      'data.go.th',
      'catalogue.data.gov.bc.ca',
      'open.alberta.ca',
      'www.donneesquebec.ca',
      'ckan0.cf.opendata.inter.prod-toronto.ca',
      'data.nsw.gov.au',
      'www.data.qld.gov.au',
      'discover.data.vic.gov.au',
      'data.sa.gov.au',
      'catalogue.data.wa.gov.au',
      'data.boston.gov',
      'admin.opendatani.gov.uk',
      'opendata.nhsbsa.net',
      'www.opendata.nhs.scot',
      'data.overheid.nl',
      'catalogodatos.gub.uy',
      'datos.gob.cl',
      'data.virginia.gov',
      'data.ca.gov',
      'opendata.hawaii.gov',
      'datenregister.berlin.de',
      'dati.toscana.it',
      'dati.trentino.it',
      'data.wprdc.org',
      'www.phoenixopendata.com',
      'data.milwaukee.gov',
      'data.houstontx.gov',
      'data.sanantonio.gov',
      'data.stadt-zuerich.ch',
      'opendata-ajuntament.barcelona.cat',
      'data.humdata.org',
      'www.fema.gov',
    ]),
    adapterFiles: Object.freeze(['packages/sunrey-chain/src/world-data/live-transport.ts']),
    adr: 'ADR-0060',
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
  | 'KILL_SWITCH_ENGAGED'
  | 'BUILD_PROVENANCE_NO_PROVENANCE'
  | 'BUILD_PROVENANCE_COMMIT_MALFORMED'
  | 'BUILD_PROVENANCE_NOT_RELEASE_BRANCH'
  | 'BUILD_PROVENANCE_PULL_REQUEST_PREVIEW';

export type LiveCapabilityResolution = {
  readonly active: ReadonlySet<string>;
  readonly refused: readonly { readonly id: string; readonly reason: LiveCapabilityRefusalReason }[];
  readonly authorizedBy: string | null;
  /** One automated-activation verdict per requested capability, for the caller to seal as evidence. */
  readonly verdicts: readonly ActivationVerdict[];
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

export function resolveLiveCapabilities(env: LiveCapabilityEnv = process.env): LiveCapabilityResolution {
  const requested = (env[LIVE_CAPABILITIES_ENV] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const authorizedBy = (env[LIVE_AUTHORIZED_BY_ENV] ?? '').trim();
  const operator = authorizedBy.length > 0 ? authorizedBy : null;
  const active = new Set<string>();
  const refused: { id: string; reason: LiveCapabilityRefusalReason }[] = [];
  const verdicts: ActivationVerdict[] = [];

  for (const id of new Set(requested)) {
    const capability = findLiveCapability(id);
    const registryRefusal: LiveCapabilityRefusalReason | null = capability ? liveCapabilityBlocker(capability) : 'UNREGISTERED';
    const verdict = evaluateActivation({ capabilityId: id, registryRefusal, requested: true, operator, env });
    verdicts.push(verdict);
    if (verdict.active) active.add(id);
    else refused.push({ id, reason: verdict.refusal as LiveCapabilityRefusalReason });
  }

  return Object.freeze({
    active,
    refused: Object.freeze(refused.map((r) => Object.freeze(r))),
    authorizedBy: operator,
    verdicts: Object.freeze(verdicts),
  });
}

export function isLiveCapabilityActive(id: string, env: LiveCapabilityEnv = process.env): boolean {
  return resolveLiveCapabilities(env).active.has(id);
}

export function assertLiveCapabilityActive(id: string, env: LiveCapabilityEnv = process.env): void {
  const resolution = resolveLiveCapabilities(env);
  if (resolution.active.has(id)) return;
  const refusal = resolution.refused.find((r) => r.id === id);
  throw new Error(
    `live capability ${id} is not active${refusal ? ` (${refusal.reason})` : ` (not listed in ${LIVE_CAPABILITIES_ENV})`}`,
  );
}
