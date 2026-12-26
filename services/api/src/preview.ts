import {
  createNativeEconomySurface,
  createSandboxWorld,
  startConsumerBff,
  type ConsumerBffRuntime,
} from './consumer/index.ts';
import type { RunningConsumerBff } from './consumer/http.ts';
import { ExchangeBffSurface } from './consumer/exchange.ts';
import {
  ComposedConsumerGrowSurface,
  createHeliosGrowBindingForPersona,
  createHeliosReader,
  sandboxInvestmentAccountsForPersona,
  type HeliosGrowBindingLike,
} from './consumer/preview-grow.ts';
import { bindDurableFinancialReadModel } from './consumer/durable-consumer-bff.ts';
import type { DurableInternalPaymentSurface } from './consumer/durable-internal-payments.ts';
import type { DurableMoneyAccountMutations } from './consumer/durable-money-account-mutations.ts';
import type { DurableExchangeSurface } from './consumer/durable-exchange.ts';
import type { DurableWalletSurface } from './consumer/durable-wallets.ts';
import type { DurableCustomerAuth } from './consumer/durable-customer-auth.ts';
import type { PersonalDataVaultProduct } from '@solstice/personal-data-vault';
import type { SimulationRuntime } from '../../accounts/src/runtime.ts';
import { createSimulationHeliosOperatorDashboard } from '@solstice/platform/helios/operator-dashboard';

export type SunReyPreviewOptions = {
  readonly host?: string;
  readonly port?: number;
  readonly allowedOrigins?: readonly string[];
  readonly allowLocalOrigins?: boolean;
  readonly allowSandboxPersonas?: boolean;
  readonly allowPreviewAuth?: boolean;
  readonly previewAuthEmail?: string;
  readonly previewAuthPassword?: string;
  readonly providerDown?: boolean;
  readonly durableFinancialRuntime?: SimulationRuntime;
  readonly durableInternalPayments?: DurableInternalPaymentSurface;
  readonly durableMoneyAccountMutations?: DurableMoneyAccountMutations;
  readonly durableWallets?: DurableWalletSurface;
  readonly durableExchange?: DurableExchangeSurface;
  readonly durableVault?: PersonalDataVaultProduct;
  /** Self-registered customer login (hosted sandbox only). Off unless configured. */
  readonly customerAuth?: DurableCustomerAuth;
};

/**
 * Compose the existing canonical Consumer BFF surfaces into one deployable
 * simulation runtime for Lovable/mobile/web integration.
 *
 * Hosted durable mode may replace account/ledger-derived reads, the wallet
 * product, and the Personal Data Vault with PostgreSQL-backed state while
 * remaining preview domains stay isolated until their own durable stores are
 * bound. This never enables live financial connectivity, mainnet signing, or
 * a second ledger.
 */
export function createSunReyPreviewRuntime(
  options: Pick<
    SunReyPreviewOptions,
    | 'providerDown'
    | 'durableFinancialRuntime'
    | 'durableMoneyAccountMutations'
    | 'durableWallets'
    | 'durableExchange'
    | 'durableVault'
    | 'customerAuth'
  > = {},
): ConsumerBffRuntime {
  const world = createSandboxWorld({ providerDown: options.providerDown === true });
  const heliosBindings = new Map<string, HeliosGrowBindingLike>();
  const investPrincipal = world.personas.investment;
  const investmentAccounts = sandboxInvestmentAccountsForPersona(investPrincipal);
  const investBinding = createHeliosGrowBindingForPersona({
    runtime: world.runtime,
    principal: investPrincipal,
    investmentAccounts,
    providers: world.providerRuntime,
  });
  heliosBindings.set(investPrincipal.customerId, investBinding);
  const heliosReader = createHeliosReader(heliosBindings);
  const previewGrow = new ComposedConsumerGrowSurface(
    world.grow,
    world.bff,
    world.growOpportunity,
    Object.freeze({
      ...heliosReader,
      paperCycleFor: (principal) => {
        const deps = heliosReader.paperCycleFor(principal);
        if (!deps) {
          return null;
        }
        return Object.freeze({
          ...deps,
          providerDown: options.providerDown === true,
        });
      },
    }),
  );
  const exchange = options.durableExchange ?? new ExchangeBffSurface(() => world.runtime.clock.now());
  const bff = options.durableFinancialRuntime
    ? bindDurableFinancialReadModel(world.bff, options.durableFinancialRuntime)
    : world.bff;
  const moneyIntegration = options.durableMoneyAccountMutations
    ? Object.freeze({
        ...world.moneyIntegration,
        durableMoneyAccountMutations: options.durableMoneyAccountMutations,
      })
    : world.moneyIntegration;
  return Object.freeze({
    bff,
    sessions: world.sessions,
    identity: world.runtime.identity.service,
    ...(options.customerAuth ? { customerAuth: options.customerAuth } : {}),
    payments: world.payments,
    agent: world.agent,
    agentRuntime: world.agentRuntime,
    // PreviewGrowSurface is an HTTP compatibility adapter around the canonical
    // ProductGrowthService. The handler recognizes the lifecycle shape by its
    // home() method; no second growth engine or execution authority is created.
    grow: previewGrow as unknown as NonNullable<ConsumerBffRuntime['grow']>,
    workOrders: world.workOrders,
    previewDiagnostics: world.previewDiagnostics,
    conversation: world.conversation,
    wallets: options.durableWallets?.product ?? world.wallets,
    moneyIntegration,
    hin: world.hin,
    hinContributions: world.hinContributions,
    nativeEconomy: createNativeEconomySurface(),
    productiveEconomy: world.productiveEconomy,
    exchange,
    dataRights: world.dataRights,
    vault: options.durableVault ?? world.vault,
    access: world.access,
    accessLive: world.accessLive,
    hinAccess: world.hinAccess,
    worldExternalData: world.worldExternalData,
    environmental: world.environmental,
    travel: world.travel,
    agentExternalEvidence: world.agentExternalEvidence,
    providerDown: world.providerDown,
    heliosOperator: createSimulationHeliosOperatorDashboard(),
  });
}

export async function startSunReyPreview(
  options: SunReyPreviewOptions = {},
): Promise<RunningConsumerBff> {
  return startConsumerBff({
    runtime: createSunReyPreviewRuntime({
      providerDown: options.providerDown === true,
      ...(options.durableFinancialRuntime ? { durableFinancialRuntime: options.durableFinancialRuntime } : {}),
      ...(options.durableMoneyAccountMutations
        ? { durableMoneyAccountMutations: options.durableMoneyAccountMutations }
        : {}),
      ...(options.durableWallets ? { durableWallets: options.durableWallets } : {}),
      ...(options.durableExchange ? { durableExchange: options.durableExchange } : {}),
      ...(options.durableVault ? { durableVault: options.durableVault } : {}),
      ...(options.customerAuth ? { customerAuth: options.customerAuth } : {}),
    }),
    ...(options.durableInternalPayments ? { durableInternalPayments: options.durableInternalPayments } : {}),
    ...(options.durableWallets ? { durableWallets: options.durableWallets } : {}),
    ...(options.host ? { host: options.host } : {}),
    ...(options.port !== undefined ? { port: options.port } : {}),
    allowedOrigins: options.allowedOrigins ?? [],
    allowLocalOrigins: options.allowLocalOrigins !== false,
    allowSandboxPersonas: options.allowSandboxPersonas === true,
    allowPreviewAuth: options.allowPreviewAuth === true,
    previewAuth: {
      ...(options.previewAuthEmail ? { email: options.previewAuthEmail } : {}),
      ...(options.previewAuthPassword ? { password: options.previewAuthPassword } : {}),
    },
  });
}
