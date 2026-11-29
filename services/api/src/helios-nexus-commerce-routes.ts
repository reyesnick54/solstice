/**
 * Helios NEXUS autonomous commerce qualification APIs (simulation).
 */

import { join } from 'node:path';

import {
  HELIOS_NEXUS_AUTONOMOUS_COMMERCE_CAPABILITY_ID,
  HELIOS_NEXUS_COMMERCE_POSTURE,
  buildHeliosNexusAutonomousCommerceReadinessReport,
  runAdversarialCommerceScenarios,
  runEnterpriseGpuProcurementDemonstration,
  buildCommerceOversightSnapshot,
  createCommerceTask,
  fixtureParticipantProfile,
  fixtureNegotiationPreferences,
  fixtureCommercialMandate,
  fixtureDiscoveryCatalog,
  createInMemoryNexusPorts,
  FIXTURE_NOW,
} from '@solstice/platform/helios/nexus-autonomous-commerce';
import { PlatformApiError } from './errors.ts';
import type { RouteDefinition } from './http.ts';

export type HeliosNexusCommerceRoutesOptions = {
  readonly environment?: 'simulation';
  readonly repoRoot?: string;
};

export function createHeliosNexusCommerceRoutes(
  options: HeliosNexusCommerceRoutesOptions = {},
): readonly RouteDefinition[] {
  const environment = options.environment ?? 'simulation';
  const repoRoot = options.repoRoot ?? join(import.meta.dirname, '../../..');

  const assertSimulation = (): void => {
    if (environment !== 'simulation') {
      throw new PlatformApiError({
        code: 'SANDBOX_ONLY',
        message: 'Helios NEXUS commerce routes are simulation-only',
        category: 'POLICY',
        retryable: false,
        httpStatus: 403,
      });
    }
  };

  return Object.freeze([
    {
      method: 'GET',
      path: '/api/v1/helios/nexus-commerce/capabilities',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return {
          status: 200,
          body: {
            capabilityId: HELIOS_NEXUS_AUTONOMOUS_COMMERCE_CAPABILITY_ID,
            posture: HELIOS_NEXUS_COMMERCE_POSTURE,
            nexusParticipationPermissioned: true,
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/helios/nexus-commerce/qualification/readiness',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return { status: 200, body: buildHeliosNexusAutonomousCommerceReadinessReport(repoRoot) };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/helios/nexus-commerce/qualification/e2e',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        const body = await runEnterpriseGpuProcurementDemonstration({
          nowUtc: FIXTURE_NOW,
          profile: fixtureParticipantProfile(),
          preferences: fixtureNegotiationPreferences(),
          mandate: fixtureCommercialMandate(),
          ports: createInMemoryNexusPorts(),
          discoveryCatalog: fixtureDiscoveryCatalog(),
          principalApprovalGranted: true,
          settlementAuthorized: true,
        });
        return { status: 200, body };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/helios/nexus-commerce/qualification/adversarial',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        return { status: 200, body: { scenarios: runAdversarialCommerceScenarios() } };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/helios/nexus-commerce/tasks/:taskId/oversight',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => {
        assertSimulation();
        const task = createCommerceTask({
          agentRef: fixtureParticipantProfile().agentIdentityRef,
          principalRef: fixtureParticipantProfile().controllingPrincipalRef,
          objective: 'Sandbox oversight fixture',
          createdAt: FIXTURE_NOW,
          financialBudgetMinor: fixtureNegotiationPreferences().maximumApprovedExpenditureMinor,
          computationalBudgetUnits: 10,
        });
        return {
          status: 200,
          body: buildCommerceOversightSnapshot({
            task,
            negotiationRound: 1,
            quotationsCollected: 3,
            pendingAuthorization: true,
            approvedBudgetMinor: fixtureNegotiationPreferences().maximumApprovedExpenditureMinor,
            mandateRevoked: false,
            evidenceRefs: ['evidence:sandbox'],
          }),
        };
      },
    },
  ]);
}