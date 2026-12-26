import { randomUUID } from 'node:crypto';

import {
  ACCOUNT_RESTRICTION_CODES,
  APPROVAL_REQUIREMENTS,
  CLIENT_RESOURCE_STATES,
  CONSUMER_ACCOUNT_TYPES,
  CONSUMER_ACTION_STATUSES,
  CONSUMER_ASSET_TYPES,
  CARD_STATUSES,
  CARD_WALLET_STATUSES,
  CONSUMER_TRANSACTION_STATUSES,
  FINANCIAL_ACCOUNT_LIFECYCLES,
  FINANCIAL_PRODUCT_TYPES,
  PRODUCT_AVAILABILITIES,
  PROVIDER_AVAILABILITIES,
  GROW_OPPORTUNITY_STATUSES,
  GROW_OPPORTUNITY_CATEGORIES,
  RISK_DISPLAY_LEVELS,
  IDENTITY_VERIFICATION_CLIENT_STATES,
  VERIFICATION_DISPLAY_STATES,
} from './types.ts';
import { PAYMENT_LIFECYCLE_STATUSES } from '../../../../packages/payments/src/platform/lifecycle.ts';
import { handleVerifiedCardWebhook, type CardWebhookBridge } from './card-webhook.ts';
import { bffError, bffFailClosedInternal, isBffError, statusForError, type BffErrorEnvelope } from './errors.ts';
import { pageSizeOf } from './pagination.ts';
import { cachePolicyForPath } from './cache.ts';
import { CONSUMER_RESOURCE_CATALOG } from './resources.ts';
import type { ConsumerBff } from './orchestrator.ts';
import { resolvePrincipal, type SessionDirectory } from './session.ts';
import { listSandboxPersonas } from './sandbox-personas.ts';
import type { IdentityService } from '../../../../packages/identity/src/service.ts';
import type { PaymentPlatform } from '../../../../packages/payments/src/platform/orchestrator.ts';
import { listPayments, listRecipients, mapPaymentOutcome } from './payments.ts';
import { dispatchAgent, type AgentBffFacade } from './agent-dispatch.ts';
import { createCanonicalToolRegistry } from '../../../../packages/sunrey-agent/src/tools/catalog.ts';
import {
  agentError,
  clientAgent,
  clientConversation,
  clientMemory,
  formatAgentSse,
} from './agent.ts';
import type { AgentConversationRuntime } from '../../../../packages/sunrey-agent/src/runtime.ts';
import { agentConversationReply, FORBIDDEN_PUBLIC_LLM_PATHS } from './agent-conversation.ts';
import type { GrowBffSurface } from './grow.ts';
import type { WorkOrderBffPort } from './work-order.ts';
import { ExchangeBffSurface as ExchangeLifecycleSurface } from './exchange.ts';
import type { ExchangeBffSurface as ExchangeProductSurface } from './exchange-bff.ts';
import {
  actorFromPrincipal,
  growCatalog,
  mapGrowFailure,
  parseCreatePlan,
  toLovableExperience,
} from './grow.ts';
import type { ProductGrowthService } from '../../../../packages/platform/src/growth/product/index.ts';
import { AgentConversationSurface } from './conversation.ts';
import { CONVERSATION_INTENTS, ACTION_CARD_STATUSES, ACTION_CARD_TYPES, ACTION_CENTER_VIEWS, AVAILABLE_ACTION_CONTROLS } from '../../../../packages/sunrey-agent/src/conversation/taxonomy.ts';
import type { WalletProductService } from '../../../../packages/custody/src/product/index.ts';
import {
  CLIENT_FINALITY_STATES,
  CUSTODY_MODELS,
  TRAVEL_RULE_CUSTOMER_STATES,
  WALLET_STATUSES,
} from '../../../../packages/custody/src/product/taxonomy.ts';
import { dispatchWallets } from './wallets.ts';
import { dispatchMoneyIntegration } from './money-integration/dispatch.ts';
import type { MoneyIntegrationPlatform } from './money-integration/platform.ts';
import { dispatchHin } from './hin.ts';
import type { InformationRightsMarketplace } from '../../../../packages/information-market/src/rights-marketplace/index.ts';
import type { NativeEconomySurface } from './native-economy-adapter.ts';
import { DATA_SOURCE_STATUSES, RIGHTS_REQUEST_KINDS, RIGHTS_REQUEST_STATES, dispatchPhaseH } from './phase-h/index.ts';
import type { PhaseHProductSurface } from './phase-h/index.ts';
import type { ProductiveEconomySurface } from './productive-economy-adapter.ts';
import type { WorldEconomySurface } from './world-economy-adapter.ts';
import type { HinContributionSurface } from './hin-adapter.ts';
import {
  HIN_PRODUCT_CATEGORIES,
  HIN_VERIFICATION_STATES,
} from '../../../../packages/human-economic-contribution/src/hin-value/index.ts';
import { dispatchBlockchain } from './blockchain.ts';
import { dispatchTravel } from './travel.ts';
import { dispatchMerchantExchange } from './merchant-exchange.ts';
import { dispatchHealthReference, HEALTH_REFERENCE_BFF_ROUTES } from './health-reference.ts';
import { dispatchEnvironmental } from './environmental.ts';
import type { EnvironmentalOracleBff } from './environmental-adapter.ts';
import { dispatchOpportunity } from './opportunity.ts';
import type { OpportunityIntelligenceBff } from './opportunity-adapter.ts';
import { dispatchSubscriptions, SUBSCRIPTION_BFF_ROUTES } from './subscriptions.ts';
import type { SubscriptionIntelligenceBff } from './subscription-intelligence-adapter.ts';
import { dispatchDataRights } from './data-rights.ts';
import { dispatchHinAccess, type HumanInformationAccessBridge } from './hin-access.ts';
import type { ConsentDataRightsEngine } from '../../../../packages/consent/src/product/engine.ts';
import type { PersonalDataVaultProduct } from '../../../../packages/personal-data-vault/src/product/index.ts';
import { dispatchVault } from './vault.ts';
import { dispatchAccess } from './access.ts';
import { createAccessConsumerBffSurface } from '../../../../packages/human-access-economy/src/consumer-bff/index.ts';
import { resourceField } from './types.ts';
import { dispatchPersonalEconomy, type PersonalEconomyBffSurface } from './personal-economy.ts';
import type { HumanAccessEconomyProduct } from '../../../../packages/human-access-economy/src/service.ts';
import type { MarketReferenceBffSurface } from './market-reference.ts';
import { createMarketReferenceBffSurface } from './market-reference.ts';
import type { CryptoMarketBffSurface } from './crypto-market.ts';
import { createCryptoMarketBffSurface } from './crypto-market.ts';
import { buildSandboxModeMetadata } from './sandbox-mode.ts';
import { buildApplicationState } from './application-state.ts';
import {
  buildActionCenter,
  dismissActionCenterItem,
  ACTION_CENTER_ITEM_STATUSES,
  type ActionCenterDeps,
} from './action-center.ts';
import { enrichHomeResource } from './home-integration.ts';
import { AGENT_AUTHORIZATION_POLICY } from './agent-authorization.ts';
import { getAgentMandate, grantAgentMandate, revokeAgentMandate } from './agent-mandates.ts';
import { dispatchVaultOpportunities } from './vault-opportunities.ts';
import { dispatchWave8, WAVE8_BFF_ROUTES } from './wave8-dispatch.ts';
import { dispatchSff3Product, SFF3_PRODUCT_BFF_ROUTES } from './sff3-product-dispatch.ts';
import { dispatchReybeam, REYBEAM_BFF_ROUTES } from './reybeam.ts';
import { authorizeConsumerRoute } from './authorization.ts';
import { dispatchInternalHelios } from '../internal-helios/dispatch.ts';
import { CONTRACT_RESPONSE_HEADERS } from './api-contract.ts';
import { BLOCKCHAIN_TX_STATUSES, ECONOMIC_CLAIM_STATUSES } from './status-semantics.ts';

export type BffRequest = {
  readonly method: string;
  readonly path: string;
  readonly query: Readonly<Record<string, string>>;
  readonly body: unknown;
  readonly authorization: string | undefined;
  readonly requestId?: string;
  readonly idempotencyKey?: string;
  readonly accept?: string;
};

export type BffResponse = {
  readonly status: number;
  readonly body: unknown;
  readonly headers: Readonly<Record<string, string>>;
  readonly eventStream?: string;
};

export type ConsumerBffRuntime = {
  readonly bff: ConsumerBff;
  readonly sessions: SessionDirectory;
  readonly identity?: IdentityService;
  readonly cardWebhook?: CardWebhookBridge;
  readonly payments?: PaymentPlatform;
  readonly agent?: AgentBffFacade;
  readonly agentRuntime?: AgentConversationRuntime;
  readonly grow?: GrowBffSurface | ProductGrowthService;
  readonly workOrders?: WorkOrderBffPort;
  readonly conversation?: AgentConversationSurface;
  readonly wallets?: WalletProductService;
  readonly hin?: InformationRightsMarketplace | HinContributionSurface;
  readonly hinContributions?: HinContributionSurface;
  readonly nativeEconomy?: NativeEconomySurface;
  readonly productiveEconomy?: ProductiveEconomySurface;
  readonly worldEconomy?: WorldEconomySurface;
  readonly exchange?: ExchangeLifecycleSurface | ExchangeProductSurface;
  readonly moneyIntegration?: MoneyIntegrationPlatform;
  readonly phaseH?: PhaseHProductSurface;
  readonly dataRights?: ConsentDataRightsEngine;
  readonly hinAccess?: HumanInformationAccessBridge;
  readonly vault?: PersonalDataVaultProduct;
  readonly access?: HumanAccessEconomyProduct;
  readonly accessLive?: import('./access-live-adapter.ts').AccessLiveBff;
  readonly personalEconomy?: PersonalEconomyBffSurface;
  readonly worldExternalData?: import('./world-external-data-adapter.ts').WorldExternalDataBff;
  readonly marketReference?: MarketReferenceBffSurface;
  readonly cryptoMarket?: CryptoMarketBffSurface;
  readonly environmental?: EnvironmentalOracleBff;
  readonly travel?: import('./travel-adapter.ts').TravelBff;
  readonly agentExternalEvidence?: import('./agent-evidence-adapter.ts').AgentExternalEvidenceBff;
  readonly opportunity?: OpportunityIntelligenceBff;
  readonly subscriptions?: SubscriptionIntelligenceBff;
  readonly previewDiagnostics?: () => Readonly<Record<string, unknown>>;
  readonly nativeAssetOnramp?: import('./native-asset-onramp.ts').NativeAssetOnRampBffSurface;
  readonly providerDown?: Readonly<Record<string, boolean>>;
  /** Durable self-registered customers (hosted sandbox); see durable-customer-auth.ts. */
  readonly customerAuth?: import('./durable-customer-auth.ts').DurableCustomerAuth;
  /** Team-only HELIOS operator dashboard (simulation / lab). */
  readonly heliosOperator?: import('@solstice/platform/helios/operator-dashboard').HeliosOperatorDashboardService;
};

const STUB_GROUPS = [
  'payments',
  'recipients',
  'fx',
  'cards',
  'grow',
  'goals',
  'portfolio',
  'agent',
  'exchange',
  'wallets',
  'hin',
  'data',
  'security',
  'notifications',
] as const;

export function handleConsumerBff(runtime: ConsumerBffRuntime, request: BffRequest): BffResponse | Promise<BffResponse> {
  const requestId = request.requestId ?? `req_${randomUUID()}`;
  const headers = {
    'cache-control': cachePolicyForPath(request.path).cacheControl,
    vary: 'Authorization',
    ...CONTRACT_RESPONSE_HEADERS,
    'x-sunrey-surface': 'CONSUMER_BFF',
    'x-sunrey-environment': 'simulation',
    'x-sunrey-sandbox-mode': 'true',
    'x-sunrey-production-active': 'false',
  };

  if (request.path === '/api/v1/webhooks/cards' && request.method === 'POST') {
    if (!runtime.cardWebhook) {
      return json(
        503,
        bffError({
          errorCode: 'FEATURE_UNAVAILABLE',
          category: 'TEMPORARY_UNAVAILABLE',
          message: 'card webhook ingestion is not connected',
          retryable: true,
          requestId,
        }),
        headers,
      );
    }
    const verified = handleVerifiedCardWebhook({
      body: request.body,
      requestId,
      bridge: runtime.cardWebhook,
    });
    if (isBffError(verified)) {
      return json(statusForError(verified), verified, headers);
    }
    return json(verified.status, verified.body, headers);
  }
  if (request.path === '/api/v1/sandbox/personas' && request.method === 'GET') {
    return json(200, { label: 'SANDBOX_FIXTURE_NON_PRODUCTION', production: false, items: listSandboxPersonas() }, headers);
  }

  if (request.path === '/api/v1/catalog/resources' && request.method === 'GET') {
    return json(200, { items: CONSUMER_RESOURCE_CATALOG }, headers);
  }
  if (request.path === '/api/v1/catalog/enums' && request.method === 'GET') {
    return json(
      200,
      {
        cardStatus: CARD_STATUSES,
        cardWalletStatus: CARD_WALLET_STATUSES,
        transactionStatus: CONSUMER_TRANSACTION_STATUSES,
        actionStatus: CONSUMER_ACTION_STATUSES,
        accountLifecycle: FINANCIAL_ACCOUNT_LIFECYCLES,
        accountProductType: FINANCIAL_PRODUCT_TYPES,
        accountRestriction: ACCOUNT_RESTRICTION_CODES,
        accountType: CONSUMER_ACCOUNT_TYPES,
        assetType: CONSUMER_ASSET_TYPES,
        riskDisplay: RISK_DISPLAY_LEVELS,
        approvalRequirement: APPROVAL_REQUIREMENTS,
        verificationState: VERIFICATION_DISPLAY_STATES,
        identityVerification: IDENTITY_VERIFICATION_CLIENT_STATES,
        providerAvailability: PROVIDER_AVAILABILITIES,
        productAvailability: PRODUCT_AVAILABILITIES,
        clientResourceState: CLIENT_RESOURCE_STATES,
        paymentStatus: PAYMENT_LIFECYCLE_STATUSES,
        growPlanStatus: [
          'DRAFT',
          'PROPOSED',
          'ACTIVE',
          'PAUSED',
          'SUPERSEDED',
          'COMPLETED',
          'CANCELLED',
        ],
        growProposalStatus: [
          'DRAFT',
          'READY',
          'PRESENTED',
          'AWAITING_APPROVAL',
          'AWAITING_STEP_UP',
          'AWAITING_COMPLIANCE',
          'APPROVED',
          'EXECUTING',
          'EXECUTED',
          'REJECTED',
          'EXPIRED',
          'FAILED',
          'CANCELLED',
          'SUPERSEDED',
        ],
        growRiskProfile: ['CONSERVATIVE', 'BALANCED', 'GROWTH'],
        growScenario: ['CONSERVATIVE', 'BASE', 'UPSIDE'],
        growOpportunityStatus: GROW_OPPORTUNITY_STATUSES,
        growOpportunityCategory: GROW_OPPORTUNITY_CATEGORIES,
        conversationIntent: CONVERSATION_INTENTS,
        actionCardType: ACTION_CARD_TYPES,
        actionCardStatus: ACTION_CARD_STATUSES,
        actionCenterView: ACTION_CENTER_VIEWS,
        actionCenterItemStatus: ACTION_CENTER_ITEM_STATUSES,
        availableActionControl: AVAILABLE_ACTION_CONTROLS,
        walletStatus: WALLET_STATUSES,
        custodyModel: CUSTODY_MODELS,
        walletFinality: CLIENT_FINALITY_STATES,
        travelRuleCustomer: TRAVEL_RULE_CUSTOMER_STATES,
        dataSourceStatus: DATA_SOURCE_STATUSES,
        rightsRequestKind: RIGHTS_REQUEST_KINDS,
        rightsRequestState: RIGHTS_REQUEST_STATES,
        hinLicenseStatus: ['PROPOSED', 'ACTIVE', 'SUSPENDED', 'REVOKED', 'EXPIRED', 'TERMINATED'],
        hinPurpose: ['RESEARCH', 'PRODUCT_IMPROVEMENT', 'AGGREGATED_ANALYTICS', 'STATISTICAL_INSIGHT', 'MODEL_EVALUATION', 'MARKETING', 'CREDIT_DECISIONING'],
        hinCategory: HIN_PRODUCT_CATEGORIES,
        hinVerification: HIN_VERIFICATION_STATES,
        blockchainTxStatus: BLOCKCHAIN_TX_STATUSES,
        economicClaimStatus: ECONOMIC_CLAIM_STATUSES,
      },
      headers,
    );
  }

  const principal = resolvePrincipal({
    authorization: request.authorization,
    requestId,
    directory: runtime.sessions,
    ...(runtime.identity ? { identity: runtime.identity } : {}),
    ...(runtime.customerAuth ? { customerAuth: runtime.customerAuth } : {}),
  });
  if (isBffError(principal)) {
    return json(statusForError(principal), principal, headers);
  }

  try {
    return dispatchAuthenticated(runtime, request, principal, requestId, headers, request.authorization);
  } catch {
    return json(500, bffFailClosedInternal(requestId), headers);
  }
}

function dispatchAuthenticated(
  runtime: ConsumerBffRuntime,
  request: BffRequest,
  principal: import('./ports.ts').BffPrincipal,
  requestId: string,
  headers: Record<string, string>,
  authorization: string | undefined,
): BffResponse | Promise<BffResponse> {
  const { method, path, query, body } = request;
  const rec = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};

  if (path.startsWith('/api/v1/internal/helios')) {
    if (!runtime.heliosOperator) {
      return json(
        503,
        bffError({
          errorCode: 'FEATURE_UNAVAILABLE',
          category: 'TEMPORARY_UNAVAILABLE',
          message: 'HELIOS operator dashboard is not configured',
          retryable: true,
          requestId,
        }),
        headers,
      );
    }
    const internal = dispatchInternalHelios({
      method,
      path,
      query,
      body,
      principal,
      requestId,
      surface: runtime.heliosOperator,
      ...(runtime.identity ? { identity: runtime.identity } : {}),
      ...(authorization ? { authorization } : {}),
    });
    if (!('notInternalHelios' in internal)) {
      return json(internal.status, internal.body, headers);
    }
  }

  const authFailure = authorizeConsumerRoute(principal, method, path, requestId);
  if (authFailure) {
    return json(statusForError(authFailure), authFailure, headers);
  }

  const wave8 = dispatchWave8(runtime, { method, path, query, accept: request.accept }, principal, requestId);
  if (wave8) {
    const mergedHeaders = Object.freeze({
      ...headers,
      ...(wave8.extraHeaders ?? {}),
    });
    if (wave8.eventStream) {
      return Object.freeze({
        status: wave8.status,
        body: wave8.body,
        headers: mergedHeaders,
        eventStream: wave8.eventStream,
      });
    }
    return json(wave8.status, wave8.body, mergedHeaders as Record<string, string>);
  }

  const sff3Product = dispatchSff3Product({ method, path, body, requestId }, principal, headers);
  if (sff3Product) {
    return json(sff3Product.status, sff3Product.body, sff3Product.headers);
  }

  if (path === '/api/v1/me' && method === 'GET') {
    return json(200, runtime.bff.profile(principal), headers);
  }
  if (path === '/api/v1/me' && method === 'PATCH') {
    return result(runtime.bff.patchProfile(principal, rec, requestId), headers);
  }
  if (path === '/api/v1/me/home' && method === 'GET') {
    const homeBase = runtime.bff.home(principal, requestId, query.valuationCurrency ?? query.valuation_currency ?? 'USD');
    if (isBffError(homeBase)) {
      return result(homeBase, headers);
    }
    let home = enrichHomeResource(homeBase, {
      wallets: runtime.wallets,
      worldExternalData: runtime.worldExternalData,
      nativeEconomy: runtime.nativeEconomy,
      actionCenterDeps: actionCenterDepsFrom(runtime),
      principal,
      now: new Date().toISOString(),
    });
    if (runtime.access) {
      const actor = Object.freeze({
        actorId: principal.actorId,
        customerId: principal.customerId,
        verified: principal.verification === 'VERIFIED' && principal.customerStatus !== 'PENDING_VERIFICATION',
        restricted: principal.restricted || principal.customerStatus === 'SUSPENDED',
      });
      const accessSummary = createAccessConsumerBffSurface(runtime.access).homeSummary(actor);
      if (accessSummary.ok) {
        const summary = accessSummary.value;
        home = Object.freeze({
          ...home,
          access: resourceField({
            state: summary.accessEnabled ? 'SIMULATION_ONLY' : 'FEATURE_DISABLED',
            availability: summary.accessEnabled ? 'AVAILABLE_SIMULATION' : 'NOT_YET_PRODUCTIZED',
            reason: summary.actionRequiredMessage,
            value: Object.freeze({
              accessEnabled: summary.accessEnabled,
              overallStatus: summary.overallStatus,
              categoryHighlights: summary.categoryHighlights,
              nextExpiration: summary.nextExpiration,
              activeBooking: summary.activeBooking,
              actionRequired: summary.actionRequired,
            }),
          }),
        });
      }
    }
    const sandbox = buildSandboxModeMetadata(principal);
    return result(Object.freeze({ ...home, sandbox }), headers);
  }
  if (path === '/api/v1/me/bootstrap' && method === 'GET') {
    const bootstrap = runtime.bff.bootstrap(principal);
    const sandbox = buildSandboxModeMetadata(principal);
    const capabilities = runtime.bff.capabilities(principal);
    const applicationState = buildApplicationState({
      now: () => new Date().toISOString(),
      principal,
      capabilities,
      sandbox,
      providerDown: runtime.providerDown,
    });
    return json(200, Object.freeze({ ...bootstrap, sandbox, applicationState }), headers);
  }
  if (path === '/api/v1/me/application-state' && method === 'GET') {
    const sandbox = buildSandboxModeMetadata(principal);
    const capabilities = runtime.bff.capabilities(principal);
    return json(
      200,
      buildApplicationState({
        now: () => new Date().toISOString(),
        principal,
        capabilities,
        sandbox,
        providerDown: runtime.providerDown,
      }),
      headers,
    );
  }
  if (path === '/api/v1/action-center' && method === 'GET') {
    return json(200, buildActionCenter(actionCenterDepsFrom(runtime), principal), headers);
  }
  if (path.startsWith('/api/v1/action-center/') && path.endsWith('/dismiss') && method === 'POST') {
    const actionId = path.slice('/api/v1/action-center/'.length, -'/dismiss'.length);
    return json(200, dismissActionCenterItem(decodeURIComponent(actionId)), headers);
  }
  if (path === '/api/v1/agent/authorization-policy' && method === 'GET') {
    return json(200, AGENT_AUTHORIZATION_POLICY, headers);
  }
  if (path === '/api/v1/me/capabilities' && method === 'GET') {
    return json(200, runtime.bff.capabilities(principal), headers);
  }
  if (path === '/api/v1/accounts' && method === 'GET') {
    return json(200, runtime.bff.listAccounts(principal), headers);
  }
  if (path.startsWith('/api/v1/accounts/') && path.endsWith('/activity') && method === 'GET') {
    const id = path.slice('/api/v1/accounts/'.length, -'/activity'.length);
    return result(runtime.bff.accountActivity(principal, id, requestId, query.cursor, pageSizeOf(query.pageSize ?? query.page_size), query), headers);
  }
  if (path.startsWith('/api/v1/accounts/') && path.endsWith('/statement') && method === 'GET') {
    const id = path.slice('/api/v1/accounts/'.length, -'/statement'.length);
    return result(runtime.bff.accountStatement(principal, id, requestId, query.periodStart ?? query.from, query.periodEnd ?? query.to), headers);
  }
  if (path.startsWith('/api/v1/accounts/') && method === 'GET') {
    const id = path.slice('/api/v1/accounts/'.length);
    return result(runtime.bff.getAccount(principal, id, requestId), headers);
  }
  if (path === '/api/v1/cards' && method === 'POST') {
    return result(runtime.bff.issueCard(principal, rec, requestId), headers, 201);
  }
  if (path.startsWith('/api/v1/cards/') && path.endsWith('/freeze') && method === 'POST') {
    const id = path.slice('/api/v1/cards/'.length, -'/freeze'.length);
    return result(runtime.bff.freezeCard(principal, id, requestId), headers);
  }
  if (path.startsWith('/api/v1/cards/') && path.endsWith('/unfreeze') && method === 'POST') {
    const id = path.slice('/api/v1/cards/'.length, -'/unfreeze'.length);
    return result(runtime.bff.unfreezeCard(principal, id, requestId), headers);
  }
  if (path.startsWith('/api/v1/cards/') && path.endsWith('/controls') && method === 'PATCH') {
    const id = path.slice('/api/v1/cards/'.length, -'/controls'.length);
    return result(runtime.bff.patchCardControls(principal, id, rec, requestId), headers);
  }
  if (path.startsWith('/api/v1/cards/') && path.endsWith('/wallet') && method === 'GET') {
    const id = path.slice('/api/v1/cards/'.length, -'/wallet'.length);
    return result(runtime.bff.cardWallet(principal, id, requestId), headers);
  }
  if (path.startsWith('/api/v1/cards/') && method === 'GET') {
    const id = path.slice('/api/v1/cards/'.length);
    return result(runtime.bff.getCard(principal, id, requestId), headers);
  }
  if (path === '/api/v1/fx/currencies' && method === 'GET') {
    return json(200, runtime.bff.listFxCurrencies(), headers);
  }
  if (path === '/api/v1/fx/reference' && method === 'GET') {
    if (query.base && query.quote) {
      return json(200, runtime.bff.fxReferenceRate(String(query.base), String(query.quote)), headers);
    }
    if (query.base && query.quotes) {
      const quotes = String(query.quotes).split(',').map((part) => part.trim()).filter(Boolean);
      return json(200, runtime.bff.fxReferenceRates(String(query.base), quotes), headers);
    }
    return json(200, runtime.bff.listFxReferenceProviders(), headers);
  }
  const referencePairMatch = /^\/api\/v1\/fx\/reference\/([^/]+)\/([^/]+)$/.exec(path);
  if (referencePairMatch && method === 'GET') {
    const [, base, quote] = referencePairMatch;
    return json(200, runtime.bff.fxReferenceRate(base!, quote!), headers);
  }
  const referenceHistoryMatch = /^\/api\/v1\/fx\/reference\/([^/]+)\/([^/]+)\/history$/.exec(path);
  if (referenceHistoryMatch && method === 'GET') {
    const [, base, quote] = referenceHistoryMatch;
    const date = String(query.date ?? query.on ?? '2026-08-30');
    return json(200, runtime.bff.fxReferenceHistory(base!, quote!, date), headers);
  }
  if (path === '/api/v1/fx/valuation' && method === 'GET') {
    return json(200, runtime.bff.valuation(principal, query.targetCurrency ?? query.target ?? 'USD'), headers);
  }
  if (path === '/api/v1/fx/quotes' && method === 'POST') {
    return result(runtime.bff.createFxQuote(principal, rec, requestId), headers, 201);
  }
  if (path.startsWith('/api/v1/fx/quotes/') && path.endsWith('/accept') && method === 'POST') {
    const id = path.slice('/api/v1/fx/quotes/'.length, -'/accept'.length);
    return result(runtime.bff.acceptFxQuote(principal, id, rec, requestId), headers);
  }
  if (path.startsWith('/api/v1/fx/quotes/') && path.endsWith('/execute') && method === 'POST') {
    const id = path.slice('/api/v1/fx/quotes/'.length, -'/execute'.length);
    return result(runtime.bff.executeFxQuote(principal, id, rec, requestId), headers);
  }
  if (path.startsWith('/api/v1/fx/quotes/') && method === 'GET') {
    const id = path.slice('/api/v1/fx/quotes/'.length);
    return result(runtime.bff.getFxQuote(principal, id, requestId), headers);
  }
  if (runtime.agentRuntime) {
    const agents = dispatchAgents(runtime.agentRuntime, request, principal, requestId, headers);
    if (agents) {
      return agents;
    }
  }
  if (runtime.grow) {
    const grow = dispatchGrow(runtime.grow, request, principal, requestId, headers);
    if (grow) {
      return grow;
    }
  }
  if (runtime.workOrders) {
    const workOrders = dispatchWorkOrders(runtime.workOrders, request, principal, requestId, headers);
    if (workOrders) {
      return workOrders;
    }
  }
  if (runtime.moneyIntegration) {
    const money = dispatchMoneyIntegration(runtime.moneyIntegration, request, principal, headers);
    if (money) {
      return money;
    }
  }
  if (runtime.exchange) {
    const exchange = dispatchExchange(runtime.exchange, request, principal, requestId, headers, {
      skipWalletRoutes: Boolean(runtime.wallets),
    });
    if (exchange instanceof Promise) {
      return exchange;
    }
    if (exchange) {
      return exchange;
    }
  }
  if (runtime.nativeAssetOnramp) {
    const onramp = dispatchNativeAssetOnramp(runtime.nativeAssetOnramp, request, principal, requestId, headers);
    if (onramp instanceof Promise) {
      return onramp;
    }
    if (onramp) {
      return onramp;
    }
  }
  if (runtime.wallets) {
    const wallets = dispatchWallets(
      runtime.wallets,
      request,
      principal,
      requestId,
      headers,
      runtime.identity ? { resolveActorContext: (actorId) => runtime.identity!.resolveActorContext(actorId) } : undefined,
    );
    if (wallets) {
      return wallets;
    }
  }
  const blockchain = dispatchBlockchain(request, requestId, headers);
  if (blockchain) {
    return blockchain;
  }

  const travel = dispatchTravel(request, requestId, headers);
  if (travel) {
    return travel;
  }

  const merchantExchange = dispatchMerchantExchange(
    { method: request.method, path: request.path, query: request.query, body: request.body },
    requestId,
    headers,
  );
  if (merchantExchange) {
    return merchantExchange;
  }

  const healthReference = dispatchHealthReference(request, requestId, headers);
  if (healthReference) {
    return healthReference;
  }

  const environmental = dispatchEnvironmental(request, requestId, headers, runtime.environmental);
  if (environmental) {
    return environmental;
  }

  const opportunity = dispatchOpportunity(request, requestId, headers, runtime.opportunity);
  if (opportunity) {
    return opportunity;
  }

  if (runtime.subscriptions && request.path.startsWith('/api/v1/subscriptions')) {
    return dispatchSubscriptions(request, requestId, headers, runtime.subscriptions, principal);
  }
  if (runtime.hin && isRightsMarketplace(runtime.hin)) {
    const hin = dispatchHin(runtime.hin, request, principal, requestId, headers);
    if (hin) {
      return hin;
    }
  }
  if (runtime.dataRights) {
    const dataRights = dispatchDataRights(
      runtime.dataRights,
      request,
      principal,
      requestId,
      headers,
      runtime.identity
        ? { resolveActorContext: (actorId) => runtime.identity!.resolveActorContext(actorId) }
        : undefined,
    );
    if (dataRights) {
      return dataRights;
    }
  }
  if (runtime.hinAccess) {
    const hinAccess = dispatchHinAccess(runtime.hinAccess, request, principal, requestId, headers);
    if (hinAccess) {
      return hinAccess;
    }
  }
  if (runtime.vault && runtime.identity) {
    const vaultOpportunities = dispatchVaultOpportunities(
      runtime.vault,
      request,
      principal,
      new Date().toISOString(),
      headers,
      requestId,
    );
    if (vaultOpportunities) {
      return vaultOpportunities;
    }
    const vault = dispatchVault(
      runtime.vault,
      request,
      principal,
      requestId,
      headers,
      { resolveActorContext: (actorId) => runtime.identity!.resolveActorContext(actorId) },
    );
    if (vault) {
      return vault;
    }
  }
  if (runtime.access) {
    const access = dispatchAccess(runtime.access, request, principal, requestId, headers, {
      ...(runtime.accessLive ? { accessLive: runtime.accessLive } : {}),
    });
    if (access) {
      return access;
    }
  }
  const reybeam = dispatchReybeam(
    {
      method: request.method,
      path: request.path,
      body: request.body,
      ...(request.idempotencyKey ? { idempotencyKey: request.idempotencyKey } : {}),
    },
    principal,
    requestId,
    headers,
  );
  if (reybeam) {
    return reybeam;
  }
  if (runtime.personalEconomy) {
    const personalEconomy = dispatchPersonalEconomy(
      runtime.personalEconomy,
      request,
      principal,
      requestId,
      headers,
    );
    if (personalEconomy) {
      return json(personalEconomy.status, personalEconomy.body, personalEconomy.headers);
    }
  }
  if (runtime.payments) {
    const payments = dispatchPayments(runtime.payments, request, principal, requestId, headers);
    if (payments) {
      return payments;
    }
  } else if (
    (path === '/api/v1/payments' || path === '/api/v1/recipients') &&
    method !== 'GET'
  ) {
    return json(
      405,
      bffError({
        errorCode: 'METHOD_NOT_ALLOWED',
        category: 'VALIDATION',
        message: 'payment platform is not attached to this runtime',
        retryable: false,
        requestId,
      }),
      headers,
    );
  }

  if (runtime.agent) {
    const agent = dispatchAgent(runtime.agent, request, principal, requestId, headers);
    if (agent) {
      return agent;
    }
  }
  if (runtime.conversation) {
    const conversation = dispatchConversation(runtime.conversation, request, principal, requestId, headers);
    if (conversation) {
      return conversation;
    }
  }
  if ((FORBIDDEN_PUBLIC_LLM_PATHS as readonly string[]).includes(path)) {
    return json(
      404,
      bffError({
        errorCode: 'NOT_FOUND',
        category: 'NOT_FOUND',
        message: 'raw LLM inference is not a public consumer endpoint; use Agent conversation routes',
        retryable: false,
        requestId,
      }),
      headers,
    );
  }

  if (path.startsWith('/api/v1/agent/conversations/') && path.endsWith('/messages') && method === 'POST') {
    const conversationId = path.slice('/api/v1/agent/conversations/'.length, -'/messages'.length);
    const text = typeof rec.text === 'string' ? rec.text : typeof rec.message === 'string' ? rec.message : '';
    const reply = agentConversationReply({ conversationId, requestId, text });
    if ((request.accept ?? '').includes('text/event-stream')) {
      return Object.freeze({
        status: 200,
        body: reply.sse,
        headers: Object.freeze({
          ...headers,
          'cache-control': 'no-store, no-cache, private',
          'content-type': 'text/event-stream; charset=utf-8',
        }),
      });
    }
    return json(200, reply, { ...headers, 'cache-control': 'no-store, no-cache, private' });
  }
  if (runtime.grow) {
    const grow = dispatchGrow(runtime.grow, request, principal, requestId, headers);
    if (grow) {
      return grow;
    }
  }
  if (path === '/api/v1/grow/portfolio' && method === 'GET') {
    return result(runtime.bff.growPortfolio(principal, requestId), headers);
  }
  if (path === '/api/v1/grow/portfolio/holdings' && method === 'GET') {
    return result(runtime.bff.growHoldings(principal, requestId), headers);
  }
  if (path === '/api/v1/grow/portfolio/performance' && method === 'GET') {
    return result(runtime.bff.growPerformance(principal, requestId), headers);
  }
  if (path === '/api/v1/grow/portfolio/allocation' && method === 'GET') {
    return result(runtime.bff.growAllocation(principal, requestId), headers);
  }
  if (path === '/api/v1/grow/portfolio/risk' && method === 'GET') {
    return result(runtime.bff.growRisk(principal, requestId), headers);
  }
  if ((path === '/api/v1/grow' || path === '/api/v1/grow/opportunities') && method === 'GET') {
    return result(runtime.bff.listGrowOpportunities(principal), headers);
  }
  if (path.startsWith('/api/v1/grow/opportunities/') && path.endsWith('/dismiss') && method === 'POST') {
    const id = path.slice('/api/v1/grow/opportunities/'.length, -'/dismiss'.length);
    return result(runtime.bff.dismissGrowOpportunity(principal, id, requestId), headers);
  }
  if (path.startsWith('/api/v1/grow/opportunities/') && path.endsWith('/start-proposal') && method === 'POST') {
    const id = path.slice('/api/v1/grow/opportunities/'.length, -'/start-proposal'.length);
    return result(runtime.bff.startGrowProposal(principal, id, requestId), headers);
  }
  if (path.startsWith('/api/v1/grow/opportunities/') && method === 'GET') {
    const id = path.slice('/api/v1/grow/opportunities/'.length);
    return result(runtime.bff.getGrowOpportunity(principal, id, requestId), headers);
  }
  if (path === '/api/v1/grow/profile' && method === 'GET') {
    return result(runtime.bff.growProfile(principal, query.valuationCurrency ?? query.valuation_currency), headers);
  }
  if (path === '/api/v1/grow/snapshot' && method === 'GET') {
    return result(runtime.bff.growSnapshot(principal, query.valuationCurrency ?? query.valuation_currency), headers);
  }
  if (path === '/api/v1/grow/goals' && method === 'GET') {
    return result(runtime.bff.growGoals(principal), headers);
  }
  if (path === '/api/v1/grow/goals' && method === 'POST') {
    return result(runtime.bff.createGrowGoal(principal, rec, requestId), headers, 201);
  }
  if (path.startsWith('/api/v1/grow/goals/') && method === 'PATCH') {
    const id = path.slice('/api/v1/grow/goals/'.length);
    return result(runtime.bff.patchGrowGoal(principal, id, rec, requestId), headers);
  }
  if (path === '/api/v1/grow/insights' && method === 'GET') {
    return result(runtime.bff.growInsights(principal), headers);
  }
  if (path === '/api/v1/grow/suitability' && method === 'GET') {
    return result(runtime.bff.growSuitability(principal), headers);
  }
  if (path === '/api/v1/grow/suitability' && method === 'POST') {
    return result(runtime.bff.submitGrowSuitability(principal, rec, requestId), headers, 201);
  }
  if (path === '/api/v1/grow/assumptions' && method === 'POST') {
    return result(runtime.bff.declareGrowAssumption(principal, rec, requestId), headers, 201);
  }
  if (path === '/api/v1/grow/classifications' && method === 'POST') {
    return result(runtime.bff.correctGrowClassification(principal, rec, requestId), headers);
  }
  if (path === '/api/v1/grow/history' && method === 'GET') {
    return result(runtime.bff.growHistory(principal, query.series), headers);
  }
  if (path === '/api/v1/grow/agent' && method === 'GET') {
    return result(runtime.bff.growAgentProfile(principal), headers);
  }

  if (path === '/api/v1/agent/tools' && method === 'GET') {
    const tools = createCanonicalToolRegistry().list().map((tool) => ({
      toolId: tool.toolId,
      version: tool.version,
      description: tool.description,
      category: tool.category,
      riskClass: tool.riskClass,
      readOnly: tool.readOnly,
      createsProposal: tool.createsProposal,
      requiresUserApproval: tool.requiresUserApproval,
      requiredMandate: tool.requiredMandate,
      domainDependency: tool.domainDependency,
      frontendMayInvokeDirectly: false,
    }));
    return json(
      200,
      {
        tools,
        invocationPath: 'Lovable → Agent message API → Agent Runtime → Tool Runtime',
        privilegedInvokeForbidden: true,
        productionEnabled: false,
      },
      headers,
    );
  }

  if (runtime.phaseH) {
    const phaseH = dispatchPhaseH(
      runtime.phaseH,
      { method: request.method, path: request.path, body: request.body },
      principal,
      requestId,
    );
    if (phaseH) {
      return json(phaseH.status, phaseH.body, headers);
    }
  }

  if (path === '/api/v1/economy' && method === 'GET') {
    const surface = runtime.nativeEconomy;
    if (!surface) {
      return json(200, runtime.bff.featureStub('economy', principal), headers);
    }
    return json(200, surface.overview(), headers);
  }
  if (path === '/api/v1/economy/supply' && method === 'GET') {
    const surface = runtime.nativeEconomy;
    if (!surface) {
      return json(200, runtime.bff.featureStub('economy', principal), headers);
    }
    return json(200, surface.supply(), headers);
  }
  if (path.startsWith('/api/v1/economy/assets/') && method === 'GET') {
    const surface = runtime.nativeEconomy;
    if (!surface) {
      return json(200, runtime.bff.featureStub('economy', principal), headers);
    }
    const assetId = path.slice('/api/v1/economy/assets/'.length);
    const asset = surface.asset(assetId);
    if ('error' in asset) {
      return json(
        404,
        bffError({
          errorCode: 'NOT_FOUND',
          category: 'NOT_FOUND',
          message: 'native asset not found',
          retryable: false,
          requestId,
        }),
        headers,
      );
    }
    return json(200, asset, headers);
  }
  if (path === '/api/v1/economy/assets' && method === 'GET') {
    const surface = runtime.nativeEconomy;
    if (!surface) {
      return json(200, runtime.bff.featureStub('economy', principal), headers);
    }
    return json(200, { items: surface.supply().assets }, headers);
  }
  if (path === '/api/v1/economy/productive' && method === 'GET') {
    const surface = runtime.productiveEconomy;
    if (!surface) {
      return json(200, runtime.bff.featureStub('economy', principal), headers);
    }
    return json(200, surface.overview(), headers);
  }
  if (path === '/api/v1/economy/productive/categories' && method === 'GET') {
    const surface = runtime.productiveEconomy;
    if (!surface) {
      return json(200, runtime.bff.featureStub('economy', principal), headers);
    }
    return json(200, { schema: 'sunrey.consumer.productive-economy.v1', items: surface.categories() }, headers);
  }
  if (path === '/api/v1/economy/productive/history' && method === 'GET') {
    const surface = runtime.productiveEconomy;
    if (!surface) {
      return json(200, runtime.bff.featureStub('economy', principal), headers);
    }
    const category = typeof request.query.category === 'string' ? request.query.category : undefined;
    return json(200, { schema: 'sunrey.consumer.productive-economy.v1', items: surface.history(category) }, headers);
  }
  if (path === '/api/v1/economy/productive/sources' && method === 'GET') {
    const surface = runtime.productiveEconomy;
    if (!surface) {
      return json(200, runtime.bff.featureStub('economy', principal), headers);
    }
    return json(200, { schema: 'sunrey.consumer.productive-economy.v1', items: surface.sources() }, headers);
  }
  if (path === '/api/v1/economy/productive/moonrey-input' && method === 'GET') {
    const surface = runtime.productiveEconomy;
    if (!surface) {
      return json(200, runtime.bff.featureStub('economy', principal), headers);
    }
    return json(200, { schema: 'sunrey.consumer.productive-economy.v1', ...surface.moonreyInput() }, headers);
  }

  if (path === '/api/v1/world/economy' && method === 'GET') {
    const world = runtime.worldExternalData;
    if (!world) {
      return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'World external data unavailable', requestId }), headers);
    }
    return json(200, world.economy(), headers);
  }
  if (path === '/api/v1/world/fx' && method === 'GET') {
    const world = runtime.worldExternalData;
    if (!world) {
      return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'World FX reference unavailable', requestId }), headers);
    }
    return json(200, world.fx(), headers);
  }
  if (path === '/api/v1/world/markets' && method === 'GET') {
    const world = runtime.worldExternalData;
    if (!world) {
      return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'World market reference unavailable', requestId }), headers);
    }
    return json(200, world.markets(), headers);
  }
  if (path === '/api/v1/world/filings' && method === 'GET') {
    const world = runtime.worldExternalData;
    if (!world) {
      return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'Company filings unavailable', requestId }), headers);
    }
    return json(200, world.filings(), headers);
  }
  if (path === '/api/v1/world/regulatory' && method === 'GET') {
    const world = runtime.worldExternalData;
    if (!world) {
      return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'Regulatory publications unavailable', requestId }), headers);
    }
    return json(200, world.regulatory(), headers);
  }
  if (path === '/api/v1/world/snapshot' && method === 'GET') {
    return handleWorldSnapshotRoute(runtime, requestId, headers);
  }
  if (path === '/api/v1/grow/context' && method === 'GET') {
    return handleGrowContextRoute(runtime, requestId, headers);
  }
  if (path === '/api/v1/agent/external-evidence' && method === 'GET') {
    return handleAgentExternalEvidenceRoute(runtime, requestId, headers);
  }
  if (path === '/api/v1/agent/external-events' && method === 'GET') {
    return handleAgentExternalEventsRoute(runtime, requestId, headers, principal);
  }
  if (path === '/api/v1/travel/overview' && method === 'GET') {
    return handleTravelOverviewRoute(runtime, request, requestId, headers);
  }
  if (path === '/api/v1/economy/productive/snapshot' && method === 'GET') {
    return handleProductiveEconomySnapshotRoute(runtime, requestId, headers);
  }
  if (path === '/api/v1/world/physical-economy' && method === 'GET') {
    const world = runtime.worldExternalData;
    if (!world) {
      return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'Physical economy data unavailable', requestId }), headers);
    }
    return json(200, world.physicalEconomy(), headers);
  }
  if (path === '/api/v1/world/energy' && method === 'GET') {
    const world = runtime.worldExternalData;
    if (!world) {
      return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'Energy data unavailable', requestId }), headers);
    }
    return json(200, world.energy(), headers);
  }
  if (path === '/api/v1/world/weather' && method === 'GET') {
    const world = runtime.worldExternalData;
    if (!world) {
      return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'Weather data unavailable', requestId }), headers);
    }
    return json(200, world.weather(), headers);
  }
  if (path === '/api/v1/world/geospatial' && method === 'GET') {
    const world = runtime.worldExternalData;
    if (!world) {
      return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'Geospatial data unavailable', requestId }), headers);
    }
    return json(200, world.geospatial(), headers);
  }
  if (path === '/api/v1/world/maritime' && method === 'GET') {
    const world = runtime.worldExternalData;
    if (!world) {
      return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'Maritime data unavailable', requestId }), headers);
    }
    return json(200, world.maritime(), headers);
  }
  if (path === '/api/v1/world/logistics' && method === 'GET') {
    const world = runtime.worldExternalData;
    if (!world) {
      return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'Logistics data unavailable', requestId }), headers);
    }
    return json(200, world.logistics(), headers);
  }
  if (path === '/api/v1/world/productive-graph' && method === 'GET') {
    const world = runtime.worldExternalData;
    if (!world) {
      return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'Productive economic graph unavailable', requestId }), headers);
    }
    return json(200, world.productiveEconomicGraph(), headers);
  }
  if (path === '/api/v1/travel/context' && method === 'GET') {
    const world = runtime.worldExternalData;
    if (!world) {
      return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'Travel context unavailable', requestId }), headers);
    }
    return json(200, world.travelContext(), headers);
  }
  if (path === '/api/v1/world/provider-risk' && method === 'GET') {
    const world = runtime.worldExternalData;
    if (!world) {
      return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'Provider risk monitor unavailable', requestId }), headers);
    }
    return json(200, world.providerRisk(), headers);
  }
  if (path === '/api/v1/world/wave5-coverage' && method === 'GET') {
    const world = runtime.worldExternalData;
    if (!world) {
      return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'Wave 5 coverage unavailable', requestId }), headers);
    }
    return json(200, world.wave5Coverage(), headers);
  }
  const marketReference = runtime.marketReference ?? createMarketReferenceBffSurface();
  const cryptoMarket = runtime.cryptoMarket ?? createCryptoMarketBffSurface();
  if (path === '/api/v1/markets/reference' && method === 'GET') {
    return json(200, marketReference.reference(principal, requestId), headers);
  }
  if (path.startsWith('/api/v1/markets/assets/') && path.endsWith('/history') && method === 'GET') {
    const assetId = path.slice('/api/v1/markets/assets/'.length, -'/history'.length);
    const body = marketReference.history(principal, assetId, request.query, requestId);
    return json(isBffError(body) ? statusForError(body) : 200, body, headers);
  }
  if (path.startsWith('/api/v1/markets/assets/') && method === 'GET') {
    const assetId = path.slice('/api/v1/markets/assets/'.length);
    const body = marketReference.asset(principal, assetId, requestId);
    return json(isBffError(body) ? statusForError(body) : 200, body, headers);
  }
  if (path === '/api/v1/markets/crypto' && method === 'GET') {
    return json(200, cryptoMarket.markets(principal, requestId), headers);
  }
  if (path.startsWith('/api/v1/markets/crypto/') && path.endsWith('/history') && method === 'GET') {
    const assetId = path.slice('/api/v1/markets/crypto/'.length, -'/history'.length);
    return cryptoMarket
      .history(principal, decodeURIComponent(assetId), request.query, requestId)
      .then((body) => json(isBffError(body) ? statusForError(body) : 200, body, headers));
  }
  if (path.startsWith('/api/v1/markets/crypto/') && method === 'GET') {
    const assetId = path.slice('/api/v1/markets/crypto/'.length);
    return cryptoMarket
      .asset(principal, decodeURIComponent(assetId), requestId)
      .then((body) => json(isBffError(body) ? statusForError(body) : 200, body, headers));
  }
  if (path === '/api/v1/world/resources' && method === 'GET') {
    return json(200, marketReference.worldResources(principal, requestId), headers);
  }
  if (path.startsWith('/api/v1/world/resources/') && method === 'GET') {
    const resource = path.slice('/api/v1/world/resources/'.length);
    const body = marketReference.worldResource(principal, resource, requestId);
    return json(isBffError(body) ? statusForError(body) : 200, body, headers);
  }
  if (path === '/api/v1/world/economy/indicators' && method === 'GET') {
    const surface = runtime.worldEconomy;
    if (!surface) {
      return json(200, runtime.bff.featureStub('world', principal), headers);
    }
    return json(200, surface.indicators(), headers);
  }
  if (path.startsWith('/api/v1/world/economy/countries/') && method === 'GET') {
    const surface = runtime.worldEconomy;
    if (!surface) {
      return json(200, runtime.bff.featureStub('world', principal), headers);
    }
    const country = path.slice('/api/v1/world/economy/countries/'.length);
    return json(200, surface.country(country), headers);
  }
  if (path.startsWith('/api/v1/world/economy/series/') && method === 'GET') {
    const surface = runtime.worldEconomy;
    if (!surface) {
      return json(200, runtime.bff.featureStub('world', principal), headers);
    }
    const indicatorId = path.slice('/api/v1/world/economy/series/'.length);
    const country = request.query?.country;
    return json(200, surface.series(indicatorId, country), headers);
  }

  if (path === '/api/v1/hin/contributions' && method === 'GET') {
    const surface = hinContributionSurface(runtime);
    if (!surface) {
      return json(200, runtime.bff.featureStub('hin', principal), headers);
    }
    return json(200, surface.list(principal.customerId), headers);
  }
  if (path.startsWith('/api/v1/hin/contributions/') && method === 'GET') {
    const surface = hinContributionSurface(runtime);
    if (!surface) {
      return json(200, runtime.bff.featureStub('hin', principal), headers);
    }
    const contributionId = path.slice('/api/v1/hin/contributions/'.length);
    const item = surface.get(contributionId);
    if ('error' in item) {
      return json(
        404,
        bffError({
          errorCode: 'NOT_FOUND',
          category: 'NOT_FOUND',
          message: 'contribution not found',
          retryable: false,
          requestId,
        }),
        headers,
      );
    }
    return json(200, item, headers);
  }
  if (path === '/api/v1/hin/metrics' && method === 'GET') {
    const surface = hinContributionSurface(runtime);
    if (!surface) {
      return json(200, runtime.bff.featureStub('hin', principal), headers);
    }
    return json(200, surface.metrics(), headers);
  }
  if (path === '/api/v1/hin/me/summary' && method === 'GET') {
    const surface = hinContributionSurface(runtime);
    if (!surface) {
      return json(200, runtime.bff.featureStub('hin', principal), headers);
    }
    return json(200, surface.me(principal.customerId), headers);
  }
  if (path === '/api/v1/hin/valuation-methodologies' && method === 'GET') {
    const surface = hinContributionSurface(runtime);
    if (!surface) {
      return json(200, runtime.bff.featureStub('hin', principal), headers);
    }
    return json(200, { items: surface.methodologies(), isMintFormula: false }, headers);
  }

  if (path === '/api/v1/me/actions' && method === 'GET') {
    const center = buildActionCenter(actionCenterDepsFrom(runtime), principal);
    return json(
      200,
      resourceField({
        state: center.items.length === 0 ? 'EMPTY' : 'READY',
        availability: 'AVAILABLE_SIMULATION',
        value: center.items.filter((item) => item.status === 'ACTION_REQUIRED' || item.status === 'IN_REVIEW'),
      }),
      headers,
    );
  }

  for (const group of STUB_GROUPS) {
    if (path === `/api/v1/${group}` && method === 'GET') {
      return json(200, runtime.bff.featureStub(group, principal), headers);
    }
  }

  if (method !== 'GET' && method !== 'PATCH') {
    return json(
      405,
      bffError({
        errorCode: 'METHOD_NOT_ALLOWED',
        category: 'VALIDATION',
        message: 'method is not allowed on this consumer resource',
        retryable: false,
        requestId,
      }),
      headers,
    );
  }

  return json(
    404,
    bffError({
      errorCode: 'NOT_FOUND',
      category: 'NOT_FOUND',
      message: 'consumer resource not found',
      retryable: false,
      requestId,
    }),
    headers,
  );
}

function dispatchAgents(
  runtime: AgentConversationRuntime,
  request: BffRequest,
  principal: import('./ports.ts').BffPrincipal,
  requestId: string,
  headers: Record<string, string>,
): BffResponse | null {
  const { method, path, query, body } = request;
  const rec = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  const ownerId = principal.customerId;

  if (path === '/api/v1/agents' && method === 'GET') {
    return json(200, { items: runtime.listAgents(ownerId).map(clientAgent) }, headers);
  }
  const agentMatch = /^\/api\/v1\/agents\/([^/]+)(?:\/(.*))?$/.exec(path);
  if (!agentMatch) {
    return null;
  }
  const agentId = decodeURIComponent(agentMatch[1] ?? '');
  const rest = agentMatch[2] ?? '';

  if (rest === '' && method === 'GET') {
    const owned = runtime.getOwnedAgent(ownerId, agentId);
    if (!owned.ok) {
      return result(agentError(owned.error, requestId), headers);
    }
    return json(200, clientAgent(owned.value), headers);
  }
  if (rest === 'pause' && method === 'POST') {
    const owned = runtime.getOwnedAgent(ownerId, agentId);
    if (!owned.ok) {
      return result(agentError(owned.error, requestId), headers);
    }
    const paused = runtime.engine.pauseAgent({ agentId, actorId: principal.actorId });
    return paused.ok ? json(200, clientAgent(paused.value), headers) : result(agentError(paused.error, requestId), headers);
  }
  if (rest === 'revoke' && method === 'POST') {
    const owned = runtime.getOwnedAgent(ownerId, agentId);
    if (!owned.ok) {
      return result(agentError(owned.error, requestId), headers);
    }
    const revoked = runtime.engine.revokeAgent({ agentId, actorId: principal.actorId });
    return revoked.ok ? json(200, clientAgent(revoked.value), headers) : result(agentError(revoked.error, requestId), headers);
  }
  if (rest === 'settings' && method === 'GET') {
    const owned = runtime.getOwnedAgent(ownerId, agentId);
    if (!owned.ok) {
      return result(agentError(owned.error, requestId), headers);
    }
    return json(200, runtime.personalizationOf(ownerId, owned.value), headers);
  }
  if (rest === 'settings' && method === 'PATCH') {
    const patched = runtime.setPersonalization({
      ownerId,
      agentId,
      ...(typeof rec.verbosity === 'string' ? { verbosity: rec.verbosity as never } : {}),
      ...(typeof rec.displayCurrency === 'string' ? { displayCurrency: rec.displayCurrency } : {}),
      ...(typeof rec.language === 'string' ? { language: rec.language } : {}),
      ...(typeof rec.explanationComplexity === 'string' ? { explanationComplexity: rec.explanationComplexity as never } : {}),
      ...(typeof rec.personalizationMemoryEnabled === 'boolean'
        ? { personalizationMemoryEnabled: rec.personalizationMemoryEnabled }
        : {}),
    });
    return patched.ok ? json(200, patched.value, headers) : result(agentError(patched.error, requestId), headers);
  }
  if (rest === 'permissions' && method === 'GET') {
    const owned = runtime.getOwnedAgent(ownerId, agentId);
    if (!owned.ok) {
      return result(agentError(owned.error, requestId), headers);
    }
    const mandate = owned.value.mandateId ? runtime.engine.getMandate(owned.value.mandateId) : undefined;
    return json(
      200,
      {
        agentId,
        assistScopes: mandate?.assistScopes ?? [],
        actionClasses: mandate?.permissions.actionClasses ?? [],
        budget: mandate
          ? {
              perTransaction: mandate.budget.perTransaction.toString(),
              perPeriod: mandate.budget.perPeriod.toString(),
              maxProposalAmount: mandate.budget.maxProposalAmount?.toString() ?? null,
            }
          : null,
        executionPrivileges: Object.freeze([]),
        authorizationPolicy: AGENT_AUTHORIZATION_POLICY,
      },
      headers,
    );
  }
  if (rest === 'mandates' && method === 'GET') {
    return result(getAgentMandate(runtime, principal, agentId, requestId), headers);
  }
  if (rest === 'mandates' && method === 'POST') {
    return result(grantAgentMandate(runtime, principal, agentId, rec, requestId, new Date().toISOString()), headers, 201);
  }
  const mandateRevokeMatch = /^mandates\/([^/]+)\/revoke$/.exec(rest);
  if (mandateRevokeMatch && method === 'POST') {
    void mandateRevokeMatch;
    return result(revokeAgentMandate(runtime, principal, agentId, requestId), headers);
  }
  if (rest === 'memories' && method === 'GET') {
    const listed = runtime.listMemories(ownerId, agentId);
    return listed.ok ? json(200, { items: listed.value.map(clientMemory) }, headers) : result(agentError(listed.error, requestId), headers);
  }
  if (rest === 'memories' && method === 'POST') {
    const created = runtime.createMemory({
      ownerId,
      agentId,
      actorId: principal.actorId,
      category: (typeof rec.category === 'string' ? rec.category : 'USER_PREFERENCE') as never,
      content: typeof rec.content === 'string' ? rec.content : '',
      source: (typeof rec.source === 'string' ? rec.source : 'USER_DECLARED') as never,
    });
    return created.ok ? json(201, clientMemory(created.value), headers) : result(agentError(created.error, requestId), headers);
  }
  const memoryMatch = /^memories\/([^/]+)$/.exec(rest);
  if (memoryMatch && method === 'PATCH') {
    const corrected = runtime.correctMemory({
      ownerId,
      agentId,
      memoryId: decodeURIComponent(memoryMatch[1] ?? ''),
      content: typeof rec.content === 'string' ? rec.content : '',
      actorId: principal.actorId,
    });
    return corrected.ok ? json(200, clientMemory(corrected.value), headers) : result(agentError(corrected.error, requestId), headers);
  }
  if (memoryMatch && method === 'DELETE') {
    const deleted = runtime.deleteMemory({
      ownerId,
      agentId,
      memoryId: decodeURIComponent(memoryMatch[1] ?? ''),
      actorId: principal.actorId,
    });
    return deleted.ok ? json(200, { deleted: true }, headers) : result(agentError(deleted.error, requestId), headers);
  }
  if (rest === 'conversations' && method === 'GET') {
    const listed = runtime.listConversations(ownerId, agentId);
    return listed.ok ? json(200, { items: listed.value.map(clientConversation) }, headers) : result(agentError(listed.error, requestId), headers);
  }
  if (rest === 'conversations' && method === 'POST') {
    const created = runtime.createConversation({
      ownerId,
      agentId,
      ...(typeof rec.title === 'string' ? { title: rec.title } : {}),
    });
    return created.ok ? json(201, clientConversation(created.value), headers) : result(agentError(created.error, requestId), headers);
  }
  const conversationMatch = /^conversations\/([^/]+)(?:\/(.*))?$/.exec(rest);
  if (!conversationMatch) {
    return null;
  }
  const conversationId = decodeURIComponent(conversationMatch[1] ?? '');
  const conversationRest = conversationMatch[2] ?? '';
  if (conversationRest === '' && method === 'GET') {
    const found = runtime.getConversation(ownerId, agentId, conversationId);
    if (!found.ok) {
      return result(agentError(found.error, requestId), headers);
    }
    const messages = runtime.engine.store.messagesForConversation(conversationId);
    return json(200, { ...clientConversation(found.value), messages }, headers);
  }
  if (conversationRest === 'messages' && method === 'POST') {
    const text = typeof rec.text === 'string' ? rec.text : typeof rec.content === 'string' ? rec.content : '';
    const posted = runtime.postMessage({
      ownerId,
      agentId,
      conversationId,
      text,
      actorId: principal.actorId,
    });
    if (!posted.ok) {
      return result(agentError(posted.error, requestId), headers);
    }
    const stream = query.stream === '1' || query.stream === 'true';
    const payload = {
      conversationId,
      userMessage: posted.value.userMessage,
      agentMessage: posted.value.agentMessage,
      stream: posted.value.chunks,
      financialStateChanged: false,
      executionCompleted: false,
    };
    if (stream) {
      return Object.freeze({
        status: 200,
        body: payload,
        headers: Object.freeze({
          ...headers,
          'content-type': 'text/event-stream',
          'cache-control': 'no-cache',
        }),
        eventStream: formatAgentSse(posted.value.chunks),
      });
    }
    return json(200, payload, headers);
  }
  return null;
}

function dispatchPayments(
  platform: PaymentPlatform,
  request: BffRequest,
  principal: import('./ports.ts').BffPrincipal,
  requestId: string,
  headers: Record<string, string>,
): BffResponse | null {
  const { method, path, body } = request;
  const rec = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  const idempotencyKey =
    request.idempotencyKey ??
    (typeof rec.idempotencyKey === 'string' ? rec.idempotencyKey : `idem_${requestId}`);

  if (path === '/api/v1/recipients' && method === 'GET') {
    return json(200, listRecipients(platform, principal), headers);
  }
  if (path === '/api/v1/recipients' && method === 'POST') {
    const created = platform.createRecipient({
      actorId: principal.actorId,
      ownerId: principal.customerId,
      accountId: str(rec.accountId) ?? str(rec.sourceAccountId) ?? '',
      kind: rec.kind === 'BUSINESS' ? 'BUSINESS' : 'PERSON',
      destinationCountry: str(rec.country) ?? str(rec.destinationCountry) ?? principal.jurisdiction,
      currency: str(rec.currency) ?? 'USD',
      legalName: str(rec.displayName) ?? str(rec.legalName) ?? '',
      accountCoordinate: {
        scheme: str(rec.scheme) ?? (rec.destinationType === 'SUNREY_USER' ? 'SUNREY_ACCOUNT' : 'IBAN'),
        value: str(rec.destinationAccountId) ?? str(rec.accountNumber) ?? str(rec.value) ?? '',
      },
      ...(typeof rec.relationship === 'string' ? { relationship: rec.relationship } : {}),
      ...(typeof rec.purpose === 'string' ? { purpose: rec.purpose } : {}),
      clientBody: rec,
      idempotencyKey,
      ...(typeof rec.id === 'string' ? { beneficiaryId: rec.id } : {}),
    });
    const mapped = mapPaymentOutcome(created, requestId);
    return result(mapped, headers);
  }
  if (path.startsWith('/api/v1/recipients/') && method === 'GET') {
    const id = path.slice('/api/v1/recipients/'.length);
    return result(mapPaymentOutcome(platform.getRecipient(principal.customerId, id), requestId), headers);
  }
  if (path === '/api/v1/payments/quote' && method === 'POST') {
    const quoted = platform.quote({
      actorId: principal.actorId,
      ownerId: principal.customerId,
      sourceAccountId: str(rec.sourceAccountId) ?? str(rec.accountId) ?? '',
      ...(typeof rec.beneficiaryId === 'string' ? { beneficiaryId: rec.beneficiaryId } : {}),
      ...(typeof rec.destinationAccountId === 'string' ? { destinationAccountId: rec.destinationAccountId } : {}),
      amountMinorUnits: str(rec.amountMinorUnits) ?? '0',
      currency: str(rec.currency) ?? 'USD',
      ...(typeof rec.railPreference === 'string' ? { railPreference: rec.railPreference as never } : {}),
      ...(typeof rec.purpose === 'string' ? { purpose: rec.purpose } : {}),
    });
    return result(mapPaymentOutcome(quoted, requestId), headers);
  }
  if (path === '/api/v1/payments' && method === 'GET') {
    return json(200, listPayments(platform, principal), headers);
  }
  if (path === '/api/v1/payments' && method === 'POST') {
    const created = platform.createPayment({
      actorId: principal.actorId,
      ownerId: principal.customerId,
      sourceAccountId: str(rec.sourceAccountId) ?? str(rec.accountId) ?? '',
      ...(typeof rec.beneficiaryId === 'string' ? { beneficiaryId: rec.beneficiaryId } : {}),
      ...(typeof rec.destinationAccountId === 'string' ? { destinationAccountId: rec.destinationAccountId } : {}),
      amountMinorUnits: str(rec.amountMinorUnits) ?? '0',
      currency: str(rec.currency) ?? 'USD',
      ...(typeof rec.quoteId === 'string' ? { quoteId: rec.quoteId } : {}),
      ...(typeof rec.purpose === 'string' ? { purpose: rec.purpose } : {}),
      ...(typeof rec.reference === 'string' ? { reference: rec.reference } : {}),
      idempotencyKey,
      ...(typeof rec.paymentId === 'string' ? { paymentId: rec.paymentId } : {}),
      ...(rec.approveNow === true ? { approveNow: true } : {}),
      ...(rec.stepUpSatisfied === true ? { stepUpSatisfied: true } : {}),
    });
    return result(mapPaymentOutcome(created, requestId), headers);
  }
  if (path.startsWith('/api/v1/payments/') && path.endsWith('/approve') && method === 'POST') {
    const id = path.slice('/api/v1/payments/'.length, -'/approve'.length);
    return result(
      mapPaymentOutcome(
        platform.approvePayment({
          actorId: principal.actorId,
          ownerId: principal.customerId,
          paymentId: id,
          ...(typeof rec.approvalId === 'string' ? { approvalId: rec.approvalId } : {}),
        }),
        requestId,
      ),
      headers,
    );
  }
  if (path.startsWith('/api/v1/payments/') && method === 'GET') {
    const id = path.slice('/api/v1/payments/'.length);
    return result(mapPaymentOutcome(platform.getPayment(principal.customerId, id), requestId), headers);
  }
  return null;
}

async function handleWorldSnapshotRoute(
  runtime: ConsumerBffRuntime,
  requestId: string,
  headers: Record<string, string>,
): Promise<BffResponse> {
  const world = runtime.worldExternalData;
  if (!world) {
    return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'World snapshot unavailable', requestId }), headers);
  }
  return json(200, await world.worldSnapshot(), headers);
}

async function handleGrowContextRoute(
  runtime: ConsumerBffRuntime,
  requestId: string,
  headers: Record<string, string>,
): Promise<BffResponse> {
  const world = runtime.worldExternalData;
  if (!world) {
    return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'Grow external context unavailable', requestId }), headers);
  }
  return json(200, await world.growContextAsync(), headers);
}

async function handleAgentExternalEvidenceRoute(
  runtime: ConsumerBffRuntime,
  requestId: string,
  headers: Record<string, string>,
): Promise<BffResponse> {
  const evidence = runtime.agentExternalEvidence;
  if (!evidence) {
    return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'Agent external evidence unavailable', requestId }), headers);
  }
  return json(200, await evidence.evidenceCatalog(), headers);
}

function handleAgentExternalEventsRoute(
  runtime: ConsumerBffRuntime,
  requestId: string,
  headers: Record<string, string>,
  principal?: import('./ports.ts').BffPrincipal,
): BffResponse {
  const evidence = runtime.agentExternalEvidence;
  if (!evidence) {
    return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'External action events unavailable', requestId }), headers);
  }
  const baseEvents = evidence.externalEvents();
  const accessEvents =
    runtime.access && principal
      ? runtime.access.actionCenterEvents(principal.customerId)
      : Object.freeze([]);
  return json(200, Object.freeze({
    schema: 'sunrey.bff.action-center.external-events.v1',
    events: Object.freeze([...baseEvents, ...accessEvents]),
    autoNotify: false,
  }), headers);
}

async function handleTravelOverviewRoute(
  runtime: ConsumerBffRuntime,
  request: BffRequest,
  requestId: string,
  headers: Record<string, string>,
): Promise<BffResponse> {
  const travel = runtime.travel;
  if (!travel) {
    return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'Travel overview unavailable', requestId }), headers);
  }
  const q = request.query ?? {};
  const body = await travel.overview({
    originLat: q.originLat != null ? Number(q.originLat) : null,
    originLon: q.originLon != null ? Number(q.originLon) : null,
    destLat: q.destLat != null ? Number(q.destLat) : undefined,
    destLon: q.destLon != null ? Number(q.destLon) : undefined,
    destinationLabel: q.destinationLabel,
  });
  return json(200, body, headers);
}

async function handleProductiveEconomySnapshotRoute(
  runtime: ConsumerBffRuntime,
  requestId: string,
  headers: Record<string, string>,
): Promise<BffResponse> {
  const world = runtime.worldExternalData;
  if (!world) {
    return json(404, bffError({ errorCode: 'NOT_FOUND', message: 'Productive economy snapshot unavailable', requestId }), headers);
  }
  return json(200, await world.productiveEconomySnapshot(), headers);
}

function hinContributionSurface(runtime: ConsumerBffRuntime): HinContributionSurface | undefined {
  if (runtime.hinContributions) {
    return runtime.hinContributions;
  }
  if (runtime.hin && isHinContributionSurface(runtime.hin)) {
    return runtime.hin;
  }
  return undefined;
}

function isLifecycleExchange(
  exchange: ExchangeLifecycleSurface | ExchangeProductSurface,
): exchange is ExchangeLifecycleSurface {
  return typeof (exchange as ExchangeLifecycleSurface).home === 'function'
    && typeof (exchange as ExchangeLifecycleSurface).createProposal === 'function'
    && typeof (exchange as ExchangeLifecycleSurface).quote === 'function';
}

function dispatchExchange(
  exchange: ExchangeLifecycleSurface | ExchangeProductSurface,
  request: BffRequest,
  principal: import('./ports.ts').BffPrincipal,
  requestId: string,
  headers: Record<string, string>,
  options: { readonly skipWalletRoutes?: boolean } = {},
): BffResponse | null | Promise<BffResponse | null> {
  const { method, path, query, body } = request;
  const rec = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  if (isLifecycleExchange(exchange)) {
    if (path === '/api/v1/exchange' && method === 'GET') return result(exchange.home(principal, requestId), headers);
    if (path === '/api/v1/exchange/markets' && method === 'GET') return result(exchange.markets(principal, requestId), headers);
    if (path.startsWith('/api/v1/exchange/markets/') && path.endsWith('/ticker') && method === 'GET') {
      return result(exchange.ticker(principal, requestId), headers);
    }
    if (path.startsWith('/api/v1/exchange/markets/') && path.endsWith('/order-book') && method === 'GET') {
      return result(exchange.orderBook(principal, requestId), headers);
    }
    if (
      path.startsWith('/api/v1/exchange/markets/') &&
      (path.endsWith('/orderbook') || path.endsWith('/order-book')) &&
      method === 'GET'
    ) {
      return result(exchange.orderBook(principal, requestId), headers);
    }
    if (path.startsWith('/api/v1/exchange/markets/') && path.endsWith('/trades') && method === 'GET') {
      const marketId = path.slice('/api/v1/exchange/markets/'.length, -'/trades'.length);
      return result(exchange.trades(principal, marketId, requestId), headers);
    }
    if (
      path.startsWith('/api/v1/exchange/markets/') &&
      (path.endsWith('/candles') || path.endsWith('/chart')) &&
      method === 'GET'
    ) {
      return result(exchange.chart(principal, requestId), headers);
    }
    if (path.startsWith('/api/v1/exchange/markets/') && method === 'GET') {
      return result(exchange.market(principal, path.slice('/api/v1/exchange/markets/'.length), requestId), headers);
    }
    if (path === '/api/v1/exchange/eligibility' && method === 'GET') return result(exchange.eligibility(principal, requestId), headers);
    if (path === '/api/v1/exchange/holdings' && method === 'GET') return result(exchange.holdings(principal, requestId), headers);
    if (path === '/api/v1/exchange/portfolio' && method === 'GET') return result(exchange.portfolio(principal, requestId), headers);
    if (path === '/api/v1/exchange/transactions' && method === 'GET') return result(exchange.exchangeTransactions(principal, requestId), headers);
    if (path === '/api/v1/exchange/quotes' && method === 'POST') {
      return (async () => result(await exchange.quote(principal, rec, requestId), headers, 201))();
    }
    if (path === '/api/v1/exchange/fund' && method === 'POST') {
      return (async () => result(await exchange.fund(principal, requestId), headers))();
    }
    if (path === '/api/v1/exchange/preview' && method === 'POST') return result(exchange.preview(principal, rec, requestId), headers);
    if (path === '/api/v1/exchange/proposals' && method === 'POST') return result(exchange.createProposal(principal, rec, requestId), headers, 201);
    if (path.startsWith('/api/v1/exchange/proposals/') && path.endsWith('/approve') && method === 'POST') {
      const id = path.slice('/api/v1/exchange/proposals/'.length, -'/approve'.length);
      return result(exchange.approve(principal, id, rec, requestId), headers);
    }
    if (path.startsWith('/api/v1/exchange/proposals/') && path.endsWith('/submit') && method === 'POST') {
      const id = path.slice('/api/v1/exchange/proposals/'.length, -'/submit'.length);
      return (async () => result(await exchange.submit(principal, id, rec, requestId), headers))();
    }
    if (path === '/api/v1/exchange/orders' && method === 'GET') return result(exchange.orders(principal, requestId), headers);
    if (path === '/api/v1/exchange/orders' && method === 'POST') {
      return (async () => result(await exchange.submitConfirmedOrder(principal, rec, requestId), headers, 201))();
    }
    if (path.startsWith('/api/v1/exchange/orders/') && path.endsWith('/cancel') && method === 'POST') {
      const id = path.slice('/api/v1/exchange/orders/'.length, -'/cancel'.length);
      return (async () => result(await exchange.cancelOrderById(principal, id, requestId), headers))();
    }
    if (path.startsWith('/api/v1/exchange/orders/') && method === 'GET') {
      const id = path.slice('/api/v1/exchange/orders/'.length);
      if (id.length > 0 && !id.includes('/')) {
        return result(exchange.orderById(principal, id, requestId), headers);
      }
    }
    if (path === '/api/v1/exchange/fills' && method === 'GET') return result(exchange.fills(principal, requestId), headers);
    if (path === '/api/v1/exchange/stream' && method === 'GET') {
      const stream = exchange.stream(principal, requestId);
      if ((request.accept ?? '').includes('text/event-stream')) {
        return Object.freeze({
          status: 200,
          body: (stream as { sse?: string }).sse ?? `data: ${JSON.stringify(stream)}\n\n`,
          headers: Object.freeze({
            ...headers,
            'cache-control': 'no-store, no-cache, private',
            'content-type': 'text/event-stream; charset=utf-8',
          }),
        });
      }
      return result(stream, headers);
    }
    if (path === '/api/v1/exchange/economy' && method === 'GET') return result(exchange.economy(principal, requestId), headers);
    if (path === '/api/v1/exchange/economy/status' && method === 'GET') return result(exchange.economyStatus(principal, requestId), headers);
    if (path === '/api/v1/wallets/SRC' && method === 'GET') return result(exchange.walletForAsset(principal, 'SRC', requestId), headers);
    if (path === '/api/v1/wallets/MRC' && method === 'GET') return result(exchange.walletForAsset(principal, 'MRC', requestId), headers);
    if (!options.skipWalletRoutes) {
      if (path === '/api/v1/wallets' && method === 'GET') return result(exchange.wallets(principal, requestId), headers);
      if (path === '/api/v1/wallets/deposit-address' && method === 'GET') return result(exchange.depositAddress(principal, requestId), headers);
      if (path === '/api/v1/wallets/deposits/simulate' && method === 'POST') {
        return (async () => result(await exchange.simulateDeposit(principal, rec, requestId), headers))();
      }
      if (path === '/api/v1/wallets/withdrawals/quote' && method === 'POST') return result(exchange.withdrawalQuote(principal, rec, requestId), headers);
      if (path === '/api/v1/wallets/withdrawals' && method === 'POST') {
        return (async () => result(await exchange.withdraw(principal, rec, requestId), headers))();
      }
      if (path === '/api/v1/wallets/transactions' && method === 'GET') return result(exchange.transactions(principal, requestId), headers);
    }
    if (path === '/api/v1/economy' && method === 'GET') return result(exchange.economy(principal, requestId), headers);
    if (path === '/api/v1/economy/sunrey-coin' && method === 'GET') return result(exchange.sunreyCoin(principal, requestId), headers);
    if (path === '/api/v1/economy/moonrey-coin' && method === 'GET') return result(exchange.moonreyCoin(principal, requestId), headers);
    if (path === '/api/v1/economy/status' && method === 'GET') return result(exchange.economyStatus(principal, requestId), headers);
    return null;
  }
  if ((path === '/api/v1/exchange' || path === '/api/v1/exchange/markets') && method === 'GET') {
    return result(exchange.markets(principal, requestId), headers);
  }
  if (path === '/api/v1/exchange/eligibility' && method === 'GET') {
    return result(exchange.eligibility(principal, requestId), headers);
  }
  if (path === '/api/v1/exchange/preview' && method === 'POST') {
    return result(exchange.preview(principal, rec, requestId), headers);
  }
  if (path === '/api/v1/exchange/orders' && method === 'GET') {
    return result(exchange.orders(principal, requestId), headers);
  }
  if (path === '/api/v1/exchange/orders' && method === 'POST') {
    return result(exchange.submitOrder(principal, rec, requestId), headers, 201);
  }
  if (path === '/api/v1/exchange/fills' && method === 'GET') {
    return result(exchange.fills(principal, requestId), headers);
  }
  if (path === '/api/v1/exchange/holdings' && method === 'GET') {
    return result(exchange.holdings(principal, requestId), headers);
  }
  if (path === '/api/v1/exchange/stream' && method === 'GET') {
    const after = Number(query.after ?? '0');
    const stream = exchange.stream(principal, Number.isFinite(after) ? after : 0, requestId);
    if (isBffError(stream)) {
      return result(stream, headers);
    }
    if ((request.accept ?? '').includes('text/event-stream')) {
      return Object.freeze({
        status: 200,
        body: (stream as { sse?: string }).sse ?? stream,
        headers: Object.freeze({
          ...headers,
          'cache-control': 'no-store, no-cache, private',
          'content-type': 'text/event-stream; charset=utf-8',
        }),
      });
    }
    return result(stream, headers);
  }
  if (path.startsWith('/api/v1/exchange/markets/') && path.endsWith('/ticker') && method === 'GET') {
    const instrument = path.slice('/api/v1/exchange/markets/'.length, -'/ticker'.length);
    return result(exchange.ticker(principal, instrument, requestId), headers);
  }
  if (
    path.startsWith('/api/v1/exchange/markets/') &&
    (path.endsWith('/orderbook') || path.endsWith('/order-book')) &&
    method === 'GET'
  ) {
    const suffix = path.endsWith('/order-book') ? '/order-book' : '/orderbook';
    const instrument = path.slice('/api/v1/exchange/markets/'.length, -suffix.length);
    return result(exchange.orderBook(principal, instrument, requestId), headers);
  }
  if (path.startsWith('/api/v1/exchange/markets/') && path.endsWith('/trades') && method === 'GET') {
    const instrument = path.slice('/api/v1/exchange/markets/'.length, -'/trades'.length);
    return result(exchange.trades(principal, instrument, requestId), headers);
  }
  if (
    path.startsWith('/api/v1/exchange/markets/') &&
    (path.endsWith('/candles') || path.endsWith('/chart')) &&
    method === 'GET'
  ) {
    const suffix = path.endsWith('/chart') ? '/chart' : '/candles';
    const instrument = path.slice('/api/v1/exchange/markets/'.length, -suffix.length);
    return result(exchange.candles(principal, instrument, requestId), headers);
  }
  if (path.startsWith('/api/v1/exchange/markets/') && method === 'GET') {
    const instrument = path.slice('/api/v1/exchange/markets/'.length);
    if (instrument.length > 0 && !instrument.includes('/')) {
      return result(exchange.market(principal, instrument, requestId), headers);
    }
  }
  if (path.startsWith('/api/v1/exchange/orders/') && method === 'GET') {
    const id = path.slice('/api/v1/exchange/orders/'.length);
    return result(exchange.order(principal, id, requestId), headers);
  }
  if (path.startsWith('/api/v1/exchange/orders/') && method === 'DELETE') {
    const id = path.slice('/api/v1/exchange/orders/'.length);
    return result(exchange.cancelOrder(principal, id, requestId), headers);
  }
  return null;
}

function dispatchNativeAssetOnramp(
  onramp: import('./native-asset-onramp.ts').NativeAssetOnRampBffSurface,
  request: BffRequest,
  principal: import('./ports.ts').BffPrincipal,
  requestId: string,
  headers: Record<string, string>,
): BffResponse | null | Promise<BffResponse | null> {
  const { method, path, body } = request;
  const rec = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  if (path === '/api/v1/onramp/funding-options' && method === 'GET') {
    return (async () => result(await onramp.fundingOptions(principal, requestId), headers))();
  }
  if (path === '/api/v1/onramp/funding' && method === 'POST') {
    return (async () => result(await onramp.requestFunding(principal, rec, requestId), headers, 201))();
  }
  if (path.startsWith('/api/v1/onramp/funding/') && path.endsWith('/instructions') && method === 'POST') {
    const fundingId = path.slice('/api/v1/onramp/funding/'.length, -'/instructions'.length);
    return (async () => result(await onramp.fundingInstructions(principal, fundingId, requestId), headers))();
  }
  if (path.startsWith('/api/v1/onramp/funding/') && path.endsWith('/confirm') && method === 'POST') {
    const fundingId = path.slice('/api/v1/onramp/funding/'.length, -'/confirm'.length);
    return (async () => result(await onramp.confirmFunding(principal, fundingId, requestId), headers))();
  }
  if (path === '/api/v1/onramp/purchases' && method === 'POST') {
    return (async () => result(await onramp.createPurchase(principal, rec, requestId), headers, 201))();
  }
  if (path.startsWith('/api/v1/onramp/purchases/') && path.endsWith('/quote') && method === 'POST') {
    const purchaseId = path.slice('/api/v1/onramp/purchases/'.length, -'/quote'.length);
    return (async () => result(await onramp.purchaseQuote(principal, purchaseId, requestId), headers))();
  }
  if (path.startsWith('/api/v1/onramp/purchases/') && path.endsWith('/confirm') && method === 'POST') {
    const purchaseId = path.slice('/api/v1/onramp/purchases/'.length, -'/confirm'.length);
    return (async () => result(await onramp.confirmPurchase(principal, purchaseId, rec, requestId), headers))();
  }
  if (path.startsWith('/api/v1/onramp/purchases/') && method === 'GET') {
    const purchaseId = path.slice('/api/v1/onramp/purchases/'.length);
    if (purchaseId.length > 0 && !purchaseId.includes('/')) {
      return (async () => result(await onramp.purchaseStatus(principal, purchaseId, requestId), headers))();
    }
  }
  return null;
}

type GrowHeliosSurface = GrowBffSurface & {
  readonly allocate?: (principal: import('./ports.ts').BffPrincipal, requestId: string) => unknown;
  readonly activeCapital?: (principal: import('./ports.ts').BffPrincipal, requestId: string) => unknown;
  readonly heliosPerformance?: (principal: import('./ports.ts').BffPrincipal, requestId: string) => unknown;
  readonly providerAccount?: (principal: import('./ports.ts').BffPrincipal, requestId: string) => unknown;
  readonly actionCards?: (principal: import('./ports.ts').BffPrincipal, requestId: string) => unknown;
  readonly agentState?: (principal: import('./ports.ts').BffPrincipal, requestId: string) => unknown;
  readonly activity?: (
    principal: import('./ports.ts').BffPrincipal,
    requestId: string,
    query?: Readonly<Record<string, string>>,
  ) => unknown;
};

function callGrowHeliosMethod(
  grow: GrowHeliosSurface,
  method:
    | 'allocate'
    | 'activeCapital'
    | 'heliosPerformance'
    | 'providerAccount'
    | 'actionCards'
    | 'agentState',
  principal: import('./ports.ts').BffPrincipal,
  requestId: string,
): unknown {
  const handler = grow[method];
  if (typeof handler !== 'function') {
    return bffError({
      errorCode: 'CAPABILITY_DISABLED',
      category: 'TEMPORARY_UNAVAILABLE',
      message: `Grow ${method} requires HELIOS consumer binding`,
      retryable: false,
      requestId,
    });
  }
  return handler.call(grow, principal, requestId);
}

function callGrowActivity(
  grow: GrowHeliosSurface,
  principal: import('./ports.ts').BffPrincipal,
  requestId: string,
  query: Readonly<Record<string, string>>,
): unknown {
  if (typeof grow.activity === 'function') {
    return grow.activity(principal, requestId, query);
  }
  return bffError({
    errorCode: 'CAPABILITY_DISABLED',
    category: 'TEMPORARY_UNAVAILABLE',
    message: 'Grow activity requires HELIOS consumer binding',
    retryable: false,
    requestId,
  });
}

function isGrowBffSurface(grow: GrowBffSurface | ProductGrowthService): grow is GrowBffSurface {
  return typeof (grow as GrowBffSurface).home === 'function';
}

function isProductGrowthService(grow: GrowBffSurface | ProductGrowthService): grow is ProductGrowthService {
  return typeof (grow as ProductGrowthService).createPlan === 'function';
}

function dispatchWorkOrders(
  workOrders: WorkOrderBffPort,
  request: BffRequest,
  principal: import('./ports.ts').BffPrincipal,
  requestId: string,
  headers: Record<string, string>,
): BffResponse | null {
  const { method, path, body } = request;
  const rec = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  if (path === '/api/v1/grow/work-orders' && method === 'GET') {
    return result(workOrders.list(principal, requestId), headers);
  }
  if (path === '/api/v1/grow/work-orders' && method === 'POST') {
    return result(workOrders.create(principal, rec, requestId), headers, 201);
  }
  if (path.startsWith('/api/v1/grow/work-orders/') && method === 'GET') {
    const id = path.slice('/api/v1/grow/work-orders/'.length);
    return result(workOrders.get(principal, id, requestId), headers);
  }
  return null;
}

function dispatchGrow(
  grow: GrowBffSurface | ProductGrowthService,
  request: BffRequest,
  principal: import('./ports.ts').BffPrincipal,
  requestId: string,
  headers: Record<string, string>,
): BffResponse | null {
  const { method, path, body, query } = request;
  const rec = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  if (isGrowBffSurface(grow)) {
    if (path === '/api/v1/grow' && method === 'GET') return result(grow.home(principal, requestId), headers);
    if (path === '/api/v1/grow/snapshot' && method === 'GET') return result(grow.snapshot(principal, requestId), headers);
    if (path === '/api/v1/grow/goals' && method === 'GET') return result(grow.goals(principal, requestId), headers);
    if (path === '/api/v1/grow/goals' && method === 'POST') return result(grow.createGoal(principal, rec, requestId), headers, 201);
    if (path === '/api/v1/goals' && method === 'GET') return result(grow.goals(principal, requestId), headers);
    if (path === '/api/v1/grow/opportunities' && method === 'GET') return result(grow.opportunities(principal, requestId), headers);
    if (path.startsWith('/api/v1/grow/opportunities/') && path.endsWith('/dismiss') && method === 'POST') {
      const id = path.slice('/api/v1/grow/opportunities/'.length, -'/dismiss'.length);
      return result(grow.dismissOpportunity(principal, id, requestId), headers);
    }
    if (path === '/api/v1/grow/plan' && method === 'GET') return result(grow.plan(principal, requestId), headers);
    if (path === '/api/v1/grow/plan/request' && method === 'POST') return result(grow.requestNewPlan(principal, requestId), headers);
    if (path === '/api/v1/grow/plan/pause' && method === 'POST') return result(grow.pause(principal, requestId), headers);
    if (path === '/api/v1/grow/plan/resume' && method === 'POST') return result(grow.resume(principal, requestId), headers);
    if (path === '/api/v1/grow/plan/progress' && method === 'GET') return result(grow.planProgress(principal, requestId), headers);
    if (path === '/api/v1/grow/scenarios' && method === 'GET') return result(grow.scenarios(principal, requestId), headers);
    if (path === '/api/v1/grow/proposals' && method === 'POST') return result(grow.createProposal(principal, rec, requestId), headers, 201);
    if (path.startsWith('/api/v1/grow/proposals/') && path.endsWith('/modify') && method === 'POST') {
      const id = path.slice('/api/v1/grow/proposals/'.length, -'/modify'.length);
      return result(grow.modifyProposal(principal, id, rec, requestId), headers);
    }
    if (path.startsWith('/api/v1/grow/proposals/') && path.endsWith('/approve') && method === 'POST') {
      const id = path.slice('/api/v1/grow/proposals/'.length, -'/approve'.length);
      return result(grow.approveProposal(principal, id, rec, requestId), headers);
    }
    if (path.startsWith('/api/v1/grow/proposals/') && path.endsWith('/execute') && method === 'POST') {
      const id = path.slice('/api/v1/grow/proposals/'.length, -'/execute'.length);
      return result(grow.executeProposal(principal, id, rec, requestId), headers);
    }
    if (path.startsWith('/api/v1/grow/proposals/') && method === 'GET') {
      return result(grow.getProposal(principal, path.slice('/api/v1/grow/proposals/'.length), requestId), headers);
    }
    if (path.startsWith('/api/v1/grow/executions/') && method === 'GET') {
      return result(grow.executionStatus(principal, path.slice('/api/v1/grow/executions/'.length), requestId), headers);
    }
    if (path === '/api/v1/grow/portfolio' && method === 'GET') return result(grow.portfolio(principal, requestId), headers);
    if (path === '/api/v1/portfolio' && method === 'GET') return result(grow.portfolio(principal, requestId), headers);
    if (path === '/api/v1/grow/portfolio/performance' && method === 'GET') {
      return result(grow.performance(principal, requestId), headers);
    }
    if (path === '/api/v1/grow/recurring' && method === 'POST') return result(grow.createRecurring(principal, rec, requestId), headers, 201);
    if (path.startsWith('/api/v1/grow/recurring/') && path.endsWith('/cancel') && method === 'POST') {
      const id = path.slice('/api/v1/grow/recurring/'.length, -'/cancel'.length);
      return result(grow.cancelRecurring(principal, id, requestId), headers);
    }
    if (path === '/api/v1/grow/monitor' && method === 'POST') return json(200, grow.monitor(principal), headers);
    if (path === '/api/v1/grow/agent-tools' && method === 'POST') return result(grow.invokeAgentTool(principal, rec, requestId), headers);
    if (path === '/api/v1/grow/summary' && method === 'GET') {
      return result(grow.productSummary(principal, requestId), headers);
    }
    if (path === '/api/v1/grow/positions' && method === 'GET') {
      return result(grow.productPositions(principal, requestId, query), headers);
    }
    if (path === '/api/v1/grow/events' && method === 'GET') {
      return result(grow.productEvents(principal, requestId, query), headers);
    }
    if (path === '/api/v1/grow/strategies' && method === 'GET') {
      return result(grow.productStrategies(principal, requestId), headers);
    }
    if (path === '/api/v1/grow/product-performance' && method === 'GET') {
      return result(grow.productPerformance(principal, requestId, query), headers);
    }
    if (path === '/api/v1/grow/overview' && method === 'GET') return result(grow.overview(principal, requestId), headers);
    if (path === '/api/v1/grow/allocate' && method === 'GET') {
      return result(callGrowHeliosMethod(grow, 'allocate', principal, requestId), headers);
    }
    if (path === '/api/v1/grow/active-capital' && method === 'GET') {
      return result(callGrowHeliosMethod(grow, 'activeCapital', principal, requestId), headers);
    }
    if (path === '/api/v1/grow/performance' && method === 'GET') {
      if (query.period) {
        return result(grow.productPerformance(principal, requestId, query), headers);
      }
      const helios = callGrowHeliosMethod(grow, 'heliosPerformance', principal, requestId);
      if (!isBffError(helios) || helios.errorCode !== 'CAPABILITY_DISABLED') {
        return result(helios, headers);
      }
      return result(grow.performance(principal, requestId), headers);
    }
    if (path === '/api/v1/grow/activity' && method === 'GET') {
      return result(callGrowActivity(grow, principal, requestId, query), headers);
    }
    if (path === '/api/v1/grow/results' && method === 'GET') return result(grow.results(principal, requestId), headers);
    if (path === '/api/v1/grow/cash' && method === 'GET') return result(grow.cashAvailable(principal, requestId), headers);
    if (path === '/api/v1/grow/provider-account' && method === 'GET') {
      return result(callGrowHeliosMethod(grow, 'providerAccount', principal, requestId), headers);
    }
    if (path === '/api/v1/grow/action-cards' && method === 'GET') {
      return result(callGrowHeliosMethod(grow, 'actionCards', principal, requestId), headers);
    }
    if (path === '/api/v1/grow/agent-state' && method === 'GET') {
      return result(callGrowHeliosMethod(grow, 'agentState', principal, requestId), headers);
    }
    if (path === '/api/v1/grow/controls/status' && method === 'GET') return result(grow.controlsStatus(principal, requestId), headers);
    if (path === '/api/v1/grow/controls/pause' && method === 'POST') return result(grow.controlsPause(principal, requestId), headers);
    if (path === '/api/v1/grow/controls/resume' && method === 'POST') return result(grow.controlsResume(principal, rec, requestId), headers);
    if (path === '/api/v1/grow/controls/close' && method === 'POST') return result(grow.controlsClose(principal, rec, requestId), headers);
    if (path === '/api/v1/grow/controls/withdraw' && method === 'POST') return result(grow.controlsWithdraw(principal, rec, requestId), headers);
    if (path === '/api/v1/grow/controls/mandate' && method === 'POST') return result(grow.controlsMandateChange(principal, rec, requestId), headers);
    if (path === '/api/v1/grow/controls/degraded' && method === 'GET') return result(grow.controlsDegraded(principal, requestId), headers);
  }
  if (!isProductGrowthService(grow)) {
    return null;
  }
  const actor = actorFromPrincipal(principal);

  if (path === '/api/v1/grow' && method === 'GET') {
    return json(200, growCatalog(grow, principal, requestId), headers);
  }
  if (path === '/api/v1/grow/plans' && method === 'POST') {
    const parsed = parseCreatePlan(principal, rec);
    if (isBffError(parsed)) {
      return json(statusForError(parsed), { ...parsed, requestId }, headers);
    }
    const created = grow.createPlan(actor, parsed);
    if (!created.ok) {
      return json(statusForError(mapGrowFailure(created.error, requestId)), mapGrowFailure(created.error, requestId), headers);
    }
    const proposal = grow.createProposal(actor, { planId: created.value.planId });
    return json(
      201,
      {
        ...created.value,
        primaryProposal: proposal.ok ? proposal.value : null,
        experience: toLovableExperience(created.value),
      },
      headers,
    );
  }
  if (path === '/api/v1/grow/plans' && method === 'GET') {
    const listed = grow.listPlans(actor, principal.customerId);
    if (!listed.ok) {
      return json(statusForError(mapGrowFailure(listed.error, requestId)), mapGrowFailure(listed.error, requestId), headers);
    }
    return json(200, { items: listed.value, productionActive: false, guaranteedOutcome: false }, headers);
  }
  if (path.startsWith('/api/v1/grow/plans/') && method === 'GET') {
    const id = path.slice('/api/v1/grow/plans/'.length);
    const loaded = grow.getPlan(actor, id);
    if (!loaded.ok) {
      return json(statusForError(mapGrowFailure(loaded.error, requestId)), mapGrowFailure(loaded.error, requestId), headers);
    }
    return json(200, loaded.value, headers);
  }
  if (path === '/api/v1/grow/proposals' && method === 'POST') {
    const planId = typeof rec.planId === 'string' ? rec.planId : '';
    const created = grow.createProposal(actor, {
      planId,
      ...(typeof rec.componentKind === 'string' ? { componentKind: rec.componentKind as never } : {}),
      ...(typeof rec.opportunityId === 'string' ? { opportunityId: rec.opportunityId } : {}),
    });
    if (!created.ok) {
      return json(statusForError(mapGrowFailure(created.error, requestId)), mapGrowFailure(created.error, requestId), headers);
    }
    return json(201, created.value, headers);
  }
  if (path === '/api/v1/grow/proposals' && method === 'GET') {
    const listed = grow.listProposals(actor, principal.customerId, request.query.planId);
    if (!listed.ok) {
      return json(statusForError(mapGrowFailure(listed.error, requestId)), mapGrowFailure(listed.error, requestId), headers);
    }
    return json(200, { items: listed.value, productionActive: false }, headers);
  }
  if (path.startsWith('/api/v1/grow/proposals/') && path.endsWith('/modify') && method === 'POST') {
    const id = path.slice('/api/v1/grow/proposals/'.length, -'/modify'.length);
    const modified = grow.modifyProposal(
      actor,
      id,
      {
        ...(typeof rec.amountMinorUnits === 'string' ? { amountMinorUnits: rec.amountMinorUnits } : {}),
        ...(typeof rec.goalAllocationMinorUnits === 'string'
          ? { goalAllocationMinorUnits: rec.goalAllocationMinorUnits }
          : {}),
        ...(typeof rec.riskProfile === 'string' ? { riskProfile: rec.riskProfile as never } : {}),
      },
      rec,
    );
    if (!modified.ok) {
      return json(statusForError(mapGrowFailure(modified.error, requestId)), mapGrowFailure(modified.error, requestId), headers);
    }
    return json(200, modified.value, headers);
  }
  if (path.startsWith('/api/v1/grow/proposals/') && path.endsWith('/approve') && method === 'POST') {
    const id = path.slice('/api/v1/grow/proposals/'.length, -'/approve'.length);
    const approved = grow.approveProposal(actor, id, {
      ...(rec.stepUpSatisfied === true ? { stepUpSatisfied: true } : {}),
    });
    if (!approved.ok) {
      return json(statusForError(mapGrowFailure(approved.error, requestId)), mapGrowFailure(approved.error, requestId), headers);
    }
    return json(200, approved.value, headers);
  }
  if (path.startsWith('/api/v1/grow/proposals/') && path.endsWith('/reject') && method === 'POST') {
    const id = path.slice('/api/v1/grow/proposals/'.length, -'/reject'.length);
    const rejected = grow.rejectProposal(actor, id);
    if (!rejected.ok) {
      return json(statusForError(mapGrowFailure(rejected.error, requestId)), mapGrowFailure(rejected.error, requestId), headers);
    }
    return json(200, rejected.value, headers);
  }
  if (path.startsWith('/api/v1/grow/proposals/') && method === 'GET') {
    const id = path.slice('/api/v1/grow/proposals/'.length);
    const loaded = grow.getProposal(actor, id);
    if (!loaded.ok) {
      return json(statusForError(mapGrowFailure(loaded.error, requestId)), mapGrowFailure(loaded.error, requestId), headers);
    }
    return json(200, loaded.value, headers);
  }
  return null;
}

function dispatchConversation(
  surface: AgentConversationSurface,
  request: BffRequest,
  principal: import('./ports.ts').BffPrincipal,
  requestId: string,
  headers: Record<string, string>,
): BffResponse | null {
  const { method, path, query, body } = request;
  const rec = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  if (path === '/api/v1/agent/conversations' && method === 'POST') {
    return result(surface.start(principal, requestId), headers, 201);
  }
  if (path.startsWith('/api/v1/agent/conversations/') && path.endsWith('/messages') && method === 'POST') {
    const id = path.slice('/api/v1/agent/conversations/'.length, -'/messages'.length);
    return result(surface.message(principal, id, typeof rec.text === 'string' ? rec.text : '', requestId), headers);
  }
  if (path.startsWith('/api/v1/agent/conversations/') && path.endsWith('/events') && method === 'GET') {
    const id = path.slice('/api/v1/agent/conversations/'.length, -'/events'.length);
    return result(surface.stream(principal, id, Number.isFinite(Number(query.after ?? '0')) ? Number(query.after ?? '0') : 0, requestId), headers);
  }
  if (path.startsWith('/api/v1/agent/conversations/') && method === 'GET') {
    const id = path.slice('/api/v1/agent/conversations/'.length);
    return result(surface.getConversation(principal, id, requestId), headers);
  }
  if (path === '/api/v1/agent/actions' && method === 'GET') {
    return result(surface.listActions(principal, query.view, requestId), headers);
  }
  if (path.startsWith('/api/v1/agent/actions/') && path.endsWith('/approve') && method === 'POST') {
    const id = path.slice('/api/v1/agent/actions/'.length, -'/approve'.length);
    return result(surface.approve(principal, id, rec, requestId), headers);
  }
  if (path.startsWith('/api/v1/agent/actions/') && path.endsWith('/modify') && method === 'POST') {
    const id = path.slice('/api/v1/agent/actions/'.length, -'/modify'.length);
    return result(surface.modify(principal, id, rec, requestId), headers);
  }
  if (path.startsWith('/api/v1/agent/actions/') && path.endsWith('/reject') && method === 'POST') {
    const id = path.slice('/api/v1/agent/actions/'.length, -'/reject'.length);
    return result(surface.reject(principal, id, requestId), headers);
  }
  if (path.startsWith('/api/v1/agent/actions/') && path.endsWith('/cancel') && method === 'POST') {
    const id = path.slice('/api/v1/agent/actions/'.length, -'/cancel'.length);
    return result(surface.cancel(principal, id, requestId), headers);
  }
  if (path.startsWith('/api/v1/agent/actions/') && method === 'GET') {
    const id = path.slice('/api/v1/agent/actions/'.length);
    return result(surface.getAction(principal, id, requestId), headers);
  }
  return null;
}

function actionCenterDepsFrom(runtime: ConsumerBffRuntime): ActionCenterDeps {
  return {
    now: () => new Date().toISOString(),
    kernelActions: (principal) => {
      const home = runtime.bff.home(principal, 'action_center');
      if (isBffError(home)) {
        return [];
      }
      return home.pendingApprovals.value ?? [];
    },
    ...(runtime.conversation ? { conversation: runtime.conversation } : {}),
    ...(runtime.access ? { access: runtime.access } : {}),
    ...(runtime.agentExternalEvidence ? { agentEvidence: runtime.agentExternalEvidence } : {}),
  };
}

function isRightsMarketplace(
  value: InformationRightsMarketplace | HinContributionSurface,
): value is InformationRightsMarketplace {
  return typeof (value as InformationRightsMarketplace).earningsFor === 'function';
}

function isHinContributionSurface(
  value: InformationRightsMarketplace | HinContributionSurface,
): value is HinContributionSurface {
  return typeof (value as HinContributionSurface).methodologies === 'function';
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function result(body: unknown, headers: Record<string, string>, okStatus = 200): BffResponse {
  if (isBffError(body)) {
    return json(statusForError(body as BffErrorEnvelope), body, headers);
  }
  return json(okStatus, body, headers);
}

function json(status: number, body: unknown, headers: Record<string, string>): BffResponse {
  return Object.freeze({
    status,
    body,
    headers: Object.freeze({
      ...headers,
      'content-type': 'application/json',
    }),
  });
}

export const CONSUMER_BFF_ROUTES = [
  'GET /api/v1/me',
  'PATCH /api/v1/me',
  'GET /api/v1/me/home',
  'GET /api/v1/me/bootstrap',
  'GET /api/v1/me/application-state',
  'GET /api/v1/me/capabilities',
  'GET /api/v1/me/actions',
  'GET /api/v1/action-center',
  'POST /api/v1/action-center/{id}/dismiss',
  'GET /api/v1/agent/authorization-policy',
  'GET /api/v1/accounts',
  'POST /api/v1/accounts',
  'GET /api/v1/accounts/{id}',
  'GET /api/v1/accounts/{id}/activity',
  'GET /api/v1/accounts/{id}/statement',
  'GET /api/v1/payments',
  'POST /api/v1/payments',
  'POST /api/v1/payments/quote',
  'GET /api/v1/payments/{id}',
  'POST /api/v1/payments/{id}/approve',
  'GET /api/v1/recipients',
  'POST /api/v1/recipients',
  'GET /api/v1/recipients/{id}',
  'GET /api/v1/fx',
  'GET /api/v1/fx/currencies',
  'GET /api/v1/fx/valuation',
  'POST /api/v1/fx/quotes',
  'GET /api/v1/fx/quotes/{id}',
  'POST /api/v1/fx/quotes/{id}/accept',
  'POST /api/v1/fx/quotes/{id}/execute',
  'GET /api/v1/cards',
  'POST /api/v1/cards',
  'GET /api/v1/cards/{id}',
  'POST /api/v1/cards/{id}/freeze',
  'POST /api/v1/cards/{id}/unfreeze',
  'PATCH /api/v1/cards/{id}/controls',
  'GET /api/v1/cards/{id}/wallet',
  'GET /api/v1/grow',
  'GET /api/v1/grow/snapshot',
  'GET /api/v1/grow/goals',
  'POST /api/v1/grow/goals',
  'GET /api/v1/grow/opportunities',
  'POST /api/v1/grow/opportunities/{id}/dismiss',
  'GET /api/v1/grow/plan',
  'POST /api/v1/grow/plan/request',
  'POST /api/v1/grow/plan/pause',
  'POST /api/v1/grow/plan/resume',
  'GET /api/v1/grow/plan/progress',
  'GET /api/v1/grow/scenarios',
  'POST /api/v1/grow/plans',
  'GET /api/v1/grow/plans',
  'GET /api/v1/grow/plans/{id}',
  'GET /api/v1/grow/proposals',
  'POST /api/v1/grow/proposals',
  'GET /api/v1/grow/proposals/{id}',
  'POST /api/v1/grow/proposals/{id}/modify',
  'POST /api/v1/grow/proposals/{id}/approve',
  'POST /api/v1/grow/proposals/{id}/execute',
  'GET /api/v1/grow/executions/{id}',
  'GET /api/v1/grow/portfolio',
  'GET /api/v1/grow/performance',
  'GET /api/v1/grow/summary',
  'GET /api/v1/grow/positions',
  'GET /api/v1/grow/events',
  'GET /api/v1/grow/strategies',
  'GET /api/v1/grow/product-performance',
  'GET /api/v1/grow/overview',
  'GET /api/v1/grow/allocate',
  'GET /api/v1/grow/active-capital',
  'GET /api/v1/grow/activity',
  'GET /api/v1/grow/results',
  'GET /api/v1/grow/cash',
  'GET /api/v1/grow/provider-account',
  'GET /api/v1/grow/action-cards',
  'GET /api/v1/grow/agent-state',
  'POST /api/v1/grow/recurring',
  'POST /api/v1/grow/recurring/{id}/cancel',
  'POST /api/v1/grow/monitor',
  'GET /api/v1/grow/work-orders',
  'POST /api/v1/grow/work-orders',
  'GET /api/v1/grow/work-orders/{id}',
  'POST /api/v1/grow/agent-tools',
  'POST /api/v1/grow/proposals/{id}/reject',
  'GET /api/v1/grow/portfolio',
  'GET /api/v1/grow/portfolio/holdings',
  'GET /api/v1/grow/portfolio/performance',
  'GET /api/v1/grow/portfolio/allocation',
  'GET /api/v1/grow/portfolio/risk',
  'GET /api/v1/grow/opportunities',
  'GET /api/v1/grow/opportunities/{id}',
  'POST /api/v1/grow/opportunities/{id}/dismiss',
  'POST /api/v1/grow/opportunities/{id}/start-proposal',
  'GET /api/v1/grow/profile',
  'GET /api/v1/grow/snapshot',
  'GET /api/v1/grow/goals',
  'POST /api/v1/grow/goals',
  'PATCH /api/v1/grow/goals/{id}',
  'GET /api/v1/grow/insights',
  'GET /api/v1/grow/suitability',
  'POST /api/v1/grow/suitability',
  'POST /api/v1/grow/assumptions',
  'POST /api/v1/grow/classifications',
  'GET /api/v1/grow/history',
  'GET /api/v1/grow/agent',
  'GET /api/v1/goals',
  'GET /api/v1/portfolio',
  'GET /api/v1/agent',
  'POST /api/v1/agent/conversations',
  'POST /api/v1/agent/conversations/{id}/messages',
  'GET /api/v1/agent/conversations/{id}/stream',
  'POST /api/v1/agent/conversations/{id}/close',
  'GET /api/v1/agent/actions',
  'GET /api/v1/agent/actions/{id}',
  'POST /api/v1/agent/actions/{id}/revise',
  'POST /api/v1/agent/actions/{id}/approve',
  'POST /api/v1/agent/actions/{id}/step-up',
  'POST /api/v1/agent/actions/{id}/execute',
  'POST /api/v1/agent/actions/{id}/outcome',
  'GET /api/v1/agent/memory',
  'POST /api/v1/agent/memory',
  'GET /api/v1/agent/settings',
  'PATCH /api/v1/agent/settings',
  'POST /api/v1/agent/pause',
  'POST /api/v1/agent/revoke',
  'POST /api/v1/agent/escalations',
  'GET /api/v1/agent/audit/{actionId}',
  'GET /api/v1/agent/conversations/{id}',
  'POST /api/v1/agent/conversations/{id}/messages',
  'GET /api/v1/agent/conversations/{id}/events',
  'GET /api/v1/agent/actions',
  'GET /api/v1/agent/actions/{id}',
  'POST /api/v1/agent/actions/{id}/approve',
  'POST /api/v1/agent/actions/{id}/modify',
  'POST /api/v1/agent/actions/{id}/reject',
  'POST /api/v1/agent/actions/{id}/cancel',
  'GET /api/v1/agent/tools',
  'GET /api/v1/agents',
  'GET /api/v1/agents/{id}',
  'POST /api/v1/agents/{id}/pause',
  'POST /api/v1/agents/{id}/revoke',
  'GET /api/v1/agents/{id}/settings',
  'PATCH /api/v1/agents/{id}/settings',
  'GET /api/v1/agents/{id}/permissions',
  'GET /api/v1/agents/{id}/mandates',
  'POST /api/v1/agents/{id}/mandates',
  'POST /api/v1/agents/{id}/mandates/{mandateId}/revoke',
  'GET /api/v1/agents/{id}/memories',
  'POST /api/v1/agents/{id}/memories',
  'PATCH /api/v1/agents/{id}/memories/{memoryId}',
  'DELETE /api/v1/agents/{id}/memories/{memoryId}',
  'GET /api/v1/agents/{id}/conversations',
  'POST /api/v1/agents/{id}/conversations',
  'GET /api/v1/agents/{id}/conversations/{conversationId}',
  'POST /api/v1/agents/{id}/conversations/{conversationId}/messages',
  'POST /api/v1/agent/conversations/{id}/messages',
  'GET /api/v1/exchange',
  'GET /api/v1/exchange/markets',
  'GET /api/v1/exchange/markets/{id}',
  'GET /api/v1/exchange/markets/{id}/ticker',
  'GET /api/v1/exchange/markets/{id}/order-book',
  'GET /api/v1/exchange/markets/{id}/chart',
  'GET /api/v1/exchange/eligibility',
  'GET /api/v1/exchange/holdings',
  'GET /api/v1/onramp/funding-options',
  'POST /api/v1/onramp/funding',
  'POST /api/v1/onramp/funding/{fundingId}/instructions',
  'POST /api/v1/onramp/funding/{fundingId}/confirm',
  'POST /api/v1/onramp/purchases',
  'POST /api/v1/onramp/purchases/{purchaseId}/quote',
  'POST /api/v1/onramp/purchases/{purchaseId}/confirm',
  'GET /api/v1/onramp/purchases/{purchaseId}',
  'POST /api/v1/exchange/fund',
  'POST /api/v1/exchange/preview',
  'POST /api/v1/exchange/proposals',
  'POST /api/v1/exchange/proposals/{id}/approve',
  'POST /api/v1/exchange/proposals/{id}/submit',
  'GET /api/v1/exchange/orders',
  'GET /api/v1/exchange/fills',
  'GET /api/v1/exchange/stream',
  'GET /api/v1/blockchain/networks',
  'GET /api/v1/blockchain/networks/{network}',
  'GET /api/v1/blockchain/networks/{network}/status',
  'GET /api/v1/blockchain/networks/{network}/fees',
  'GET /api/v1/blockchain/transactions/{network}/{hash}',
  'GET /api/v1/blockchain/market-quotes',
  'GET /api/v1/wallets',
  'GET /api/v1/wallets/deposit-address',
  'POST /api/v1/wallets/deposits/simulate',
  'POST /api/v1/wallets/withdrawals/quote',
  'POST /api/v1/wallets/withdrawals',
  'GET /api/v1/wallets/transactions',
  'GET /api/v1/economy',
  'GET /api/v1/economy/sunrey-coin',
  'GET /api/v1/economy/moonrey-coin',
  'GET /api/v1/economy/status',
  'GET /api/v1/economy',
  'GET /api/v1/economy/assets',
  'GET /api/v1/economy/assets/{id}',
  'GET /api/v1/economy/supply',
  'GET /api/v1/economy/sunrey',
  'GET /api/v1/economy/moonrey',
  'GET /api/v1/economy/hin',
  'GET /api/v1/economy/productive',
  'GET /api/v1/economy/productive/{category}',
  'POST /api/v1/economy/productive/observe',
  'POST /api/v1/economy/basis-proposal',
  'GET /api/v1/economy/productive',
  'GET /api/v1/economy/productive/categories',
  'GET /api/v1/economy/productive/history',
  'GET /api/v1/economy/productive/sources',
  'GET /api/v1/economy/productive/moonrey-input',
  'GET /api/v1/markets/reference',
  'GET /api/v1/markets/assets/{id}',
  'GET /api/v1/markets/assets/{id}/history',
  'GET /api/v1/markets/crypto',
  'GET /api/v1/markets/crypto/{assetId}',
  'GET /api/v1/markets/crypto/{assetId}/history',
  'GET /api/v1/world/resources',
  'GET /api/v1/world/resources/{resource}',
  'GET /api/v1/world/snapshot',
  'GET /api/v1/grow/context',
  'GET /api/v1/travel/overview',
  'GET /api/v1/agent/external-evidence',
  'GET /api/v1/agent/external-events',
  'GET /api/v1/economy/productive/snapshot',
  'GET /api/v1/world/environmental',
  'GET /api/v1/world/environmental/weather',
  'GET /api/v1/world/environmental/forecast',
  'GET /api/v1/world/environmental/air-quality',
  'GET /api/v1/world/environmental/water',
  'GET /api/v1/environmental/separation-proof',
  'GET /api/v1/environmental/agent-evidence',
  'GET /api/v1/environmental/travel-context',
  'GET /api/v1/opportunities/jobs',
  'GET /api/v1/opportunities/skills',
  'GET /api/v1/opportunities/occupations',
  'GET /api/v1/opportunities/intelligence',
  'GET /api/v1/opportunities/coverage',
  'GET /api/v1/world/opportunities',
  ...HEALTH_REFERENCE_BFF_ROUTES,
  'GET /api/v1/hin/contributions',
  'GET /api/v1/hin/contributions/{id}',
  'GET /api/v1/hin/metrics',
  'GET /api/v1/hin/me/summary',
  'GET /api/v1/hin/valuation-methodologies',
  'GET /api/v1/exchange/markets',
  'GET /api/v1/exchange/markets/{instrument}',
  'GET /api/v1/exchange/markets/{instrument}/ticker',
  'GET /api/v1/exchange/markets/{instrument}/orderbook',
  'GET /api/v1/exchange/markets/{instrument}/trades',
  'GET /api/v1/exchange/markets/{instrument}/candles',
  'GET /api/v1/exchange/eligibility',
  'POST /api/v1/exchange/preview',
  'GET /api/v1/exchange/orders',
  'POST /api/v1/exchange/orders',
  'GET /api/v1/exchange/orders/{id}',
  'DELETE /api/v1/exchange/orders/{id}',
  'GET /api/v1/exchange/fills',
  'GET /api/v1/exchange/holdings',
  'GET /api/v1/exchange/stream',
  'GET /api/v1/wallets',
  'GET /api/v1/wallets/{id}',
  'GET /api/v1/wallets/{id}/deposit-address',
  'GET /api/v1/wallets/{id}/transactions',
  'POST /api/v1/wallets/{id}/withdrawal-quote',
  'POST /api/v1/wallets/{id}/withdrawals',
  'GET /api/v1/wallets/{id}/withdrawals/{withdrawalId}',
  'GET /api/v1/money/holdings',
  'GET /api/v1/money/history',
  'GET /api/v1/money/settlements',
  'POST /api/v1/money/reconcile',
  'GET /api/v1/money/market-price-boundary',
  'POST /api/v1/sandbox/funding',
  'GET /api/v1/assets',
  'GET /api/v1/assets/{assetId}',
  'GET /api/v1/hin/rights',
  'GET /api/v1/hin/licenses',
  'GET /api/v1/hin/earnings',
  'GET /api/v1/hin/earnings/activity',
  'GET /api/v1/hin/permissions',
  'GET /api/v1/hin/usage',
  'GET /api/v1/hin/participation',
  'POST /api/v1/hin/participation/pause',
  'POST /api/v1/hin/participation/withdraw',
  'GET /api/v1/data',
  'GET /api/v1/data/categories',
  'GET /api/v1/data/sources',
  'GET /api/v1/data/records',
  'POST /api/v1/data/records',
  'POST /api/v1/data/records/ingest',
  'GET /api/v1/data/records/{id}',
  'POST /api/v1/data/records/{id}/derive',
  'GET /api/v1/data/records/{id}/history',
  'POST /api/v1/data/records/{id}/correct',
  'POST /api/v1/data/records/{id}/dispute',
  'POST /api/v1/data/records/{id}/delete',
  'GET /api/v1/data/access-history',
  'GET /api/v1/data/permissions',
  'POST /api/v1/data/permissions',
  'POST /api/v1/data/permissions/{id}/revoke',
  'GET /api/v1/data/consent',
  'GET /api/v1/data/consent/{id}/receipt',
  'GET /api/v1/data/agent-access',
  'POST /api/v1/data/agent-access/read',
  'GET /api/v1/data/agent-access/summary',
  'GET /api/v1/data/hin',
  'POST /api/v1/data/hin/participate',
  'POST /api/v1/data/hin/stop/request',
  'POST /api/v1/data/hin/stop',
  'GET /api/v1/data/contributions',
  'POST /api/v1/data/contributions',
  'GET /api/v1/data/earnings',
  'GET /api/v1/data/licenses',
  'POST /api/v1/data/licenses',
  'POST /api/v1/data/licenses/{id}/approve',
  'POST /api/v1/data/licenses/{id}/pay',
  'POST /api/v1/data/licenses/{id}/revoke',
  'GET /api/v1/data/rights',
  'POST /api/v1/data/rights',
  'POST /api/v1/data/export',
  'GET /api/v1/data/retention',
  'GET /api/v1/data/gates',
  'GET /api/v1/data/statuses',
  'GET /api/v1/data/permissions',
  'GET /api/v1/data/consents',
  'POST /api/v1/data/consents',
  'POST /api/v1/data/consents/{id}/revoke',
  'GET /api/v1/data/access-history',
  'GET /api/v1/data/who',
  'POST /api/v1/data/rights/requests',
  'GET /api/v1/data/rights/requests',
  'GET /api/v1/data/opportunities',
  'GET /api/v1/data/opportunities/{id}',
  'POST /api/v1/data/opportunities/{id}/opt-in',
  'POST /api/v1/data/opportunities/{id}/decline',
  'GET /api/v1/data/participation/history',
  'GET /api/v1/data/compensation/history',
  'GET /api/v1/data/consent/status',
  'GET /api/v1/hin/participation',
  'POST /api/v1/hin/participation/enroll',
  'POST /api/v1/hin/participation/pause',
  'POST /api/v1/hin/participation/withdraw',
  'GET /api/v1/data/vault/opportunities',
  'GET /api/v1/data/vault',
  'GET /api/v1/data/vault/categories',
  'GET /api/v1/data/vault/records',
  'GET /api/v1/data/vault/records/{id}',
  'GET /api/v1/data/vault/records/{id}/history',
  'POST /api/v1/data/vault/records/{id}/corrections',
  'PATCH /api/v1/data/vault/records/{id}',
  'GET /api/v1/data/vault/sources',
  'GET /api/v1/data/vault/access',
  'GET /api/v1/data/vault/corrections',
  'POST /api/v1/data/vault/export',
  'GET /api/v1/data/vault/export/status',
  'GET /api/v1/data/vault/export/{id}',
  'GET /api/v1/access',
  'GET /api/v1/access/overview',
  'GET /api/v1/access/home-summary',
  'GET /api/v1/access/landing',
  'GET /api/v1/access/history',
  'GET /api/v1/access/upcoming',
  'GET /api/v1/access/receipts',
  'GET /api/v1/access/receipts/{id}',
  'GET /api/v1/access/refund-receipts/{id}',
  'GET /api/v1/access/transactions/{id}',
  'GET /api/v1/access/transactions/{id}/checkout',
  'POST /api/v1/access/transactions/{id}/checkout',
  'POST /api/v1/access/transactions/{id}/confirm',
  'POST /api/v1/access/transactions/{id}/cancel',
  'GET /api/v1/access/transactions/{id}/support-context',
  'GET /api/v1/access/categories',
  'GET /api/v1/access/categories/{category}',
  'GET /api/v1/access/entitlements',
  'GET /api/v1/access/entitlements/{id}',
  'GET /api/v1/access/reservations',
  'GET /api/v1/access/activity',
  'GET /api/v1/access/history',
  'GET /api/v1/access/allocation/explanation',
  'GET /api/v1/access/opportunities/{id}',
  'GET /api/v1/access/transactions/{id}',
  'GET /api/v1/access/bookings/{id}',
  'POST /api/v1/access/intents',
  'POST /api/v1/access/availability',
  'POST /api/v1/access/search',
  'POST /api/v1/access/quote',
  'POST /api/v1/access/quotes',
  'POST /api/v1/access/reserve',
  'POST /api/v1/access/checkout',
  'POST /api/v1/access/reservations',
  'GET /api/v1/access/providers',
  'GET /api/v1/access/providers/{providerId}',
  'GET /api/v1/access/providers/{providerId}/health',
  'GET /api/v1/access/offers',
  'GET /api/v1/access/search',
  'GET /api/v1/access/recommendations',
  'GET /api/v1/access/provider-status',
  'POST /api/v1/access/redemptions/preview',
  'POST /api/v1/access/redemptions',
  'POST /api/v1/access/transactions/{id}/confirm',
  'POST /api/v1/access/transactions/{id}/cancel',
  'POST /api/v1/access/reservations/{id}/confirm',
  'POST /api/v1/access/reservations/{id}/cancel',
  'POST /api/v1/access/experiences/quote',
  'POST /api/v1/access/experiences/{id}/confirm',
  'GET /api/v1/security',
  'GET /api/v1/notifications',
  'GET /api/v1/catalog/resources',
  'GET /api/v1/catalog/enums',
  'GET /api/v1/sandbox/personas',
  'POST /api/v1/webhooks/cards',
  ...SUBSCRIPTION_BFF_ROUTES,
  ...WAVE8_BFF_ROUTES,
  ...SFF3_PRODUCT_BFF_ROUTES,
  ...REYBEAM_BFF_ROUTES,
] as const;
