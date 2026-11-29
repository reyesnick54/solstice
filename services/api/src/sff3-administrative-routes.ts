/**
 * SFF3-054 administrative control interfaces (simulation). Dual approval where required.
 */

import {
  buildOperationPackage,
  developmentEvidence,
  evaluateApprovals,
  fixtureHumanApprovals,
  requiredRolesFor,
} from '../../../packages/sunrey-chain/src/governance-ops/engine.ts';
import { currentRepositoryGateSnapshot } from '../../../packages/sunrey-chain/src/production-handoff/production-gates/index.ts';
import { PlatformApiError } from './errors.ts';
import type { RouteDefinition } from './http.ts';
import { assertInternalOperator } from './internal-production-gates.ts';
import { SFF3_PRODUCT_API_CAPABILITY } from '@solstice/sovereign-financial-fabric/product-apis';

export function createSff3AdministrativeRoutes(options: { readonly operatorToken?: string } = {}): readonly RouteDefinition[] {
  const guard = (headers: Readonly<Record<string, string>>) => assertInternalOperator(headers, options.operatorToken);
  const sandboxCapabilitySuspend = buildOperationPackage({
    packageId: 'gov.sff3.sandbox.capability-suspend.001',
    operationType: 'FEE_POLICY',
    activation: { height: 1, timeUtc: '2099-01-01T00:00:00.000Z' },
    evidence: developmentEvidence('gov.sff3.sandbox.capability-suspend.001'),
  });
  const approvals = fixtureHumanApprovals(sandboxCapabilitySuspend);

  return Object.freeze([
    {
      method: 'GET',
      path: '/api/v1/admin/capabilities',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async ({ headers }) => {
        guard(headers);
        return {
          status: 200,
          body: Object.freeze({
            schema: 'sunrey.sff3.admin.capabilities.v1',
            controls: Object.freeze([
              'institutional.onboarding',
              'payment-provider.qualification',
              'corridor.configuration',
              'relay.operator.admission',
              'credential.revocation',
              'capability.suspension',
              'controlled.recovery',
            ]),
            productionActivationViaApi: false,
            posture: SFF3_PRODUCT_API_CAPABILITY,
          }),
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/admin/production-activation/guard',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async ({ headers }) => {
        guard(headers);
        const gates = currentRepositoryGateSnapshot();
        return {
          status: 200,
          body: Object.freeze({
            schema: 'sunrey.sff3.admin.production-guard.v1',
            mayActivateProduction: false,
            releaseDecision: gates.releaseDecision,
            apiCannotBypass: true,
          }),
        };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/admin/capability-suspension/proposals',
      endpointClass: 'internal',
      requiresIdempotency: true,
      handler: async ({ headers, body }) => {
        guard(headers);
        const record = body as { capabilityId?: string };
        const required = requiredRolesFor(sandboxCapabilitySuspend);
        const evaluation = evaluateApprovals(sandboxCapabilitySuspend, approvals);
        return {
          status: 200,
          body: Object.freeze({
            schema: 'sunrey.sff3.admin.suspension-proposal.v1',
            capabilityId: record.capabilityId ?? 'unknown',
            packageId: sandboxCapabilitySuspend.packageId,
            requiredRoles: required,
            approvalsSatisfied: evaluation.satisfied,
            dualApprovalRequired: required.length > 1,
            executed: false,
            simulationOnly: true,
          }),
        };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/admin/production-activate',
      endpointClass: 'internal',
      requiresIdempotency: true,
      handler: async ({ headers }) => {
        guard(headers);
        throw new PlatformApiError({
          code: 'POLICY_REFUSAL',
          message: 'production activation cannot be performed through administrative APIs',
          category: 'POLICY',
          retryable: false,
          httpStatus: 403,
        });
      },
    },
  ]);
}