import {
  API_VERSION,
  type RequestContext,
} from './context.ts';
import type { PlatformApiConfig } from './config.ts';
import { PlatformApiError } from './errors.ts';
import type { ReadinessReport } from './readiness.ts';
import type { RouteDefinition } from './http.ts';
import { createInternalProductionGateRoutes } from './internal-production-gates.ts';
import { createInternalAtlasOpsRoutes } from './internal-atlas-ops.ts';
import { createInternalProviderOpsRoutes } from './internal-provider-ops.ts';
import { createInternalOperationsRoutes } from './operations/routes.ts';
import { createInternalAtlasLedgerTwinRoutes } from './internal-atlas-ledger-twin.ts';
import { createInternalAtlasSettlementResilienceRoutes } from './internal-atlas-settlement-resilience.ts';
import { createInternalPrismCrossRailSettlementRoutes } from './internal-prism-cross-rail-settlement.ts';
import { createAtlasInstitutionalRoutes } from './atlas-institutional-routes.ts';
import { createInstitutionalNativeAssetOnrampRoutes } from './institutional-native-asset-onramp.ts';
import { createPrismTreasuryRiskRoutes } from './prism-treasury-risk-routes.ts';
import { createNexusSovereignInboxRoutes } from './nexus-sovereign-inbox-routes.ts';
import { createNexusEconomicPaymentRoutes } from './nexus-economic-payment-routes.ts';
import { createHeliosNexusCommerceRoutes } from './helios-nexus-commerce-routes.ts';
import { createNexusCommercialDocumentRoutes } from './nexus-commercial-documents-routes.ts';
import { createNexusVerifiedReceiptRoutes } from './nexus-verified-receipt-routes.ts';
import { createPrismInfrastructureRoutes } from './prism-infrastructure-routes.ts';
import { createPrismMetlRoutes } from './prism-metl-routes.ts';
import { createAtlasPrismIntegrationRoutes } from './atlas-prism-integration-routes.ts';
import { createSff3FinalReleaseCandidateRoutes } from './sff3-final-release-candidate-routes.ts';
import { createSff3ProductRoutes } from './sff3-product-routes.ts';
import { createPrismEnterpriseRoutes } from './prism-enterprise-routes.ts';
import { createNexusDeveloperRoutes } from './nexus-developer-routes.ts';
import { createSff3AdministrativeRoutes } from './operations/governance-routes.ts';
import { createInternalHeliosPlatformRoutes } from './internal-helios/platform-routes.ts';
import { createReyBeamExperienceRoutes } from './reybeam-experience-routes.ts';
import { createCivicVerificationRoutes } from './civic-verification-routes.ts';
import { createCivicIntegrityRoutes } from './civic-integrity-routes.ts';
import { createSkyreyVerificationRoutes } from './skyrey-verification-routes.ts';
import { createCivicPlatformRoutes } from './civic-platform-routes.ts';

export const FUTURE_NAMESPACES = [
  '/api/v1/auth',
  '/api/v1/me',
  '/api/v1/accounts',
  '/api/v1/payments',
  '/api/v1/fx',
  '/api/v1/cards',
  '/api/v1/grow',
  '/api/v1/agents',
  '/api/v1/exchange',
  '/api/v1/wallets',
  '/api/v1/economy',
  '/api/v1/assets',
  '/api/v1/hin',
  '/api/v1/data',
  '/api/v1/hin',
  '/api/v1/atlas',
  '/api/v1/institutional/integration',
  '/api/v1/sff3/release-candidate',
  '/api/v1/nexus/inbox',
  '/api/v1/nexus/receipts',
  '/api/v1/nexus/economic-payments',
  '/api/v1/helios/nexus-commerce',
  '/api/v1/experience/reybeam',
  '/v1/integrity',
] as const;

export type RouteDependencies = {
  readonly config: PlatformApiConfig;
  readonly readiness: () => Promise<ReadinessReport>;
  readonly internalOperatorToken?: string | undefined;
  readonly heliosOperatorDashboard?: import('@solstice/platform/helios/operator-dashboard').HeliosOperatorDashboardService;
  readonly resolveHeliosOperatorPrincipal?: import('./internal-helios/platform-routes.ts').InternalHeliosRouteDeps['resolveHeliosPrincipal'];
  readonly heliosOperatorIdentity?: import('@solstice/identity').IdentityService;
};

export function createRoutes(deps: RouteDependencies): readonly RouteDefinition[] {
  const routes: RouteDefinition[] = [
    {
      method: 'GET',
      path: '/health',
      endpointClass: 'public',
      requiresIdempotency: false,
      handler: async () => ({
        status: 200,
        body: {
          ok: true,
          service: 'sunrey-platform-api',
          environment: deps.config.environment,
          productionReady: false,
          productionActive: false,
          liveConnectivityEnabled: false,
        },
      }),
    },
    {
      method: 'GET',
      path: '/ready',
      endpointClass: 'public',
      requiresIdempotency: false,
      handler: async () => {
        const report = await deps.readiness();
        return {
          status: report.ready ? 200 : 503,
          body: report,
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/version',
      endpointClass: 'public',
      requiresIdempotency: false,
      handler: async () => ({
        status: 200,
        body: {
          service: 'sunrey-platform-api',
          apiVersion: API_VERSION,
          basePath: deps.config.apiBasePath,
          environment: deps.config.environment,
          deploymentTier: deps.config.deploymentTier,
          releaseId: process.env.SUNREY_RELEASE_ID ?? null,
          sourceCommit: process.env.SUNREY_SOURCE_COMMIT ?? null,
          schemaMigrationHead: process.env.SUNREY_SCHEMA_MIGRATION_HEAD ?? null,
          CORE_CODE_COMPLETE_CANDIDATE: true,
          PRODUCTION_READY: false,
          PRODUCTION_ACTIVE: false,
          LIVE_CONNECTIVITY_ENABLED: false,
          production_authorized: false,
          namespaces: FUTURE_NAMESPACES,
        },
      }),
    },
    {
      method: 'GET',
      path: '/api/v1/me',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async ({ ctx }) => meHandler(ctx),
    },
  ];

  routes.push(...createInternalProductionGateRoutes({ operatorToken: deps.internalOperatorToken }));
  routes.push(...createInternalProviderOpsRoutes({ operatorToken: deps.internalOperatorToken }));
  routes.push(...createInternalAtlasOpsRoutes({ operatorToken: deps.internalOperatorToken }));
  routes.push(...createInternalAtlasSettlementResilienceRoutes({ operatorToken: deps.internalOperatorToken }));
  routes.push(...createInternalPrismCrossRailSettlementRoutes({ operatorToken: deps.internalOperatorToken }));
  routes.push(...createInternalAtlasLedgerTwinRoutes({ operatorToken: deps.internalOperatorToken }));
  routes.push(...createCivicVerificationRoutes());
  routes.push(...createAtlasInstitutionalRoutes());
  routes.push(...createInstitutionalNativeAssetOnrampRoutes());
  routes.push(...createPrismTreasuryRiskRoutes({ environment: deps.config.environment }));
  routes.push(...createReyBeamExperienceRoutes());
  routes.push(
    ...createCivicIntegrityRoutes({
      platformEnvironment: 'SIMULATION',
      networkState: 'simulation',
    }),
  );
  if (deps.config.featureFlags.testRoutes) {
    routes.push(...createSkyreyVerificationRoutes());
  }
  routes.push(
    ...createCivicPlatformRoutes({
      deploymentTier: deps.config.deploymentTier,
      environment: 'simulation',
    }),
  );
  routes.push(...createNexusSovereignInboxRoutes());
  routes.push(...createNexusEconomicPaymentRoutes({ environment: 'simulation' }));
  routes.push(...createHeliosNexusCommerceRoutes({ environment: 'simulation' }));
  routes.push(...createNexusCommercialDocumentRoutes());
  routes.push(...createNexusVerifiedReceiptRoutes());
  routes.push(...createPrismInfrastructureRoutes({ environment: deps.config.environment }));
  routes.push(...createPrismMetlRoutes({ environment: deps.config.environment }));
  routes.push(...createAtlasPrismIntegrationRoutes());
  routes.push(...createSff3FinalReleaseCandidateRoutes());
  routes.push(...createSff3ProductRoutes({ operatorToken: deps.internalOperatorToken, repoRoot: process.cwd() }));
  routes.push(...createPrismEnterpriseRoutes());
  routes.push(...createNexusDeveloperRoutes());
  routes.push(
    ...createSff3AdministrativeRoutes({
      ...(deps.internalOperatorToken !== undefined ? { operatorToken: deps.internalOperatorToken } : {}),
    }),
  );
  routes.push(
    ...createInternalHeliosPlatformRoutes({
      ...(deps.heliosOperatorDashboard ? { operatorDashboard: deps.heliosOperatorDashboard } : {}),
      ...(deps.resolveHeliosOperatorPrincipal
        ? { resolveHeliosPrincipal: deps.resolveHeliosOperatorPrincipal }
        : {}),
      ...(deps.heliosOperatorIdentity ? { identity: deps.heliosOperatorIdentity } : {}),
    }),
  );
  routes.push(
    ...createInternalOperationsRoutes({
      config: deps.config,
      readiness: deps.readiness,
      operatorToken: deps.internalOperatorToken,
      persistenceConfigured: deps.config.databaseConfigured,
    }),
  );

  if (deps.config.featureFlags.testRoutes) {
    routes.push(
      {
        method: 'POST',
        path: '/api/v1/_test/validate',
        endpointClass: 'test',
        requiresIdempotency: false,
        schema: {
          body: {
            kind: 'object',
            required: ['name'],
            properties: {
              name: { kind: 'string', min: 1, max: 64 },
              count: { kind: 'integer', min: 0, max: 100 },
            },
          },
        },
        handler: async ({ body }) => ({
          status: 200,
          body: { accepted: true, echo: body },
        }),
      },
      {
        method: 'POST',
        path: '/api/v1/_test/idempotent',
        endpointClass: 'test',
        requiresIdempotency: true,
        schema: {
          body: {
            kind: 'object',
            required: ['nonce'],
            properties: {
              nonce: { kind: 'string', min: 1, max: 128 },
            },
          },
        },
        handler: async ({ body, ctx }) => ({
          status: 200,
          body: { accepted: true, nonce: (body as { nonce: string }).nonce, requestId: ctx.requestId },
        }),
      },
    );
  }

  return Object.freeze(routes);
}

function meHandler(ctx: RequestContext): never | { status: number; body: unknown } {
  if (!ctx.authorization.authenticated || ctx.userId === null || ctx.sessionId === null) {
    throw new PlatformApiError({
      code: 'AUTHENTICATION_REQUIRED',
      message: 'authenticated session required',
      category: 'AUTHENTICATION',
      retryable: false,
      httpStatus: 401,
    });
  }
  return {
    status: 200,
    body: {
      userId: ctx.userId,
      sessionId: ctx.sessionId,
      deviceId: ctx.deviceId,
      jurisdiction: ctx.jurisdiction,
      source: 'validated_session',
    },
  };
}
