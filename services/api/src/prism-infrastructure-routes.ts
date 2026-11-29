/**
 * PRISM infrastructure release candidate APIs (simulation).
 */

import { join } from 'node:path';
import { FrozenClock } from '../../../packages/config/src/clock.ts';
import { asCurrencyCode } from '../../../packages/domain/src/currency.ts';
import { asUtcInstant } from '../../../packages/domain/src/time.ts';
import {
  buildCustomerWithdrawalTransparencyView,
  buildOperationalRecoveryDashboard,
  buildPrismInfrastructureReleaseCandidateReadinessReport,
  buildPrismWorkPackageTruthAudit,
  createPrismInfrastructureReleaseCandidateRuntime,
  runPrismInfrastructureSandboxE2e,
  type PrismInfrastructureReleaseCandidateRuntime,
} from '@solstice/payments/prism-infrastructure-release-candidate';
import { EvidenceVault } from '../../../packages/evidence/src/vault.ts';
import { PlatformApiError } from './errors.ts';
import type { RouteDefinition } from './http.ts';

const DEMO_NOW = asUtcInstant('2026-11-29T06:00:00.000Z');

export type PrismInfrastructureRoutesOptions = {
  readonly environment?: 'simulation';
  readonly repoRoot?: string;
  readonly runtime?: PrismInfrastructureReleaseCandidateRuntime;
};

function defaultRuntime(): PrismInfrastructureReleaseCandidateRuntime {
  const clock = new FrozenClock(DEMO_NOW);
  const vault = new EvidenceVault(clock);
  return createPrismInfrastructureReleaseCandidateRuntime({ clock, vault });
}

export function createPrismInfrastructureRoutes(
  options: PrismInfrastructureRoutesOptions = {},
): readonly RouteDefinition[] {
  const environment = options.environment ?? 'simulation';
  const repoRoot = options.repoRoot ?? join(import.meta.dirname, '../../..');
  const runtime = options.runtime ?? defaultRuntime();

  const assertSimulation = (): void => {
    if (environment !== 'simulation') {
      throw new PlatformApiError({
        code: 'SANDBOX_ONLY',
        message: 'PRISM infrastructure RC routes are simulation-only',
        category: 'POLICY',
        retryable: false,
        httpStatus: 403,
      });
    }
  };

  return Object.freeze([
    {
      method: 'GET',
      path: '/api/v1/prism/withdrawals/transparency',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return {
          status: 200,
          body: buildCustomerWithdrawalTransparencyView({
            accountRef: 'acct:sandbox_demo',
            currency: asCurrencyCode('USD'),
            availableFiatBalanceMinor: 15_000_00n,
            restrictedFundsMinor: 1_200_00n,
            pendingSaleProceedsMinor: 800_00n,
            pendingWithdrawalsMinor: 500_00n,
            verificationRequired: ['KYC_TIER_2'],
            expectedSettlementTiming: 'T+2 simulation',
            applicableFeesMinor: 12_00n,
            withdrawalExceptionStatus: null,
            generatedAt: DEMO_NOW,
          }),
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/prism/recovery/dashboard',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        const body = await buildOperationalRecoveryDashboard(runtime.store, {
          unresolvedTransactionCount: 0,
          customersAffectedCount: 0,
          exposureByCurrency: { USD: '0' },
          providerHealthSummary: { 'sim-default': 'HEALTHY' },
          pendingRefundsCount: 0,
          settlementDiscrepancyCount: 0,
          generatedAt: DEMO_NOW,
        });
        return { status: 200, body };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/prism/release-candidate/readiness',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return {
          status: 200,
          body: buildPrismInfrastructureReleaseCandidateReadinessReport(repoRoot),
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/prism/release-candidate/qualification/e2e',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        const body = await runPrismInfrastructureSandboxE2e(repoRoot);
        return { status: 200, body };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/prism/release-candidate/truth-audit',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return {
          status: 200,
          body: buildPrismWorkPackageTruthAudit(repoRoot),
        };
      },
    },
  ]);
}