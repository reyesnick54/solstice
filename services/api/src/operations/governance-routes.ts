/**
 * Wave 8 — governance operations HTTP routes.
 *
 * View and approve/reject according to configured authority.
 * No single-admin mint buttons.
 */

import {
  buildOperationPackage,
  developmentEvidence,
  evaluateApprovals,
  fixtureHumanApprovals,
  publicView,
  requiredRolesFor,
  signApproval,
} from '../../../../packages/sunrey-chain/src/governance-ops/engine.ts';
import type {
  GovernanceApprovalRecord,
  GovernanceOperationPackage,
} from '../../../../packages/sunrey-chain/src/governance-ops/types.ts';
import { PlatformApiError } from '../errors.ts';
import type { RouteDefinition } from '../http.ts';
import { assertInternalOperator, sff3AdminProductionGuardBody } from '../internal-production-gates.ts';
import { SFF3_PRODUCT_API_CAPABILITY } from '@solstice/sovereign-financial-fabric/product-apis';

export type GovernanceStore = {
  readonly get: (proposalId: string) => GovernanceOperationPackage | null;
  readonly approvals: (proposalId: string) => readonly GovernanceApprovalRecord[];
  readonly saveApproval: (record: GovernanceApprovalRecord) => void;
};

export function createDefaultGovernanceStore(): GovernanceStore {
  const packages = new Map<string, GovernanceOperationPackage>();
  const approvals = new Map<string, GovernanceApprovalRecord[]>();
  const pkg = buildOperationPackage({
    packageId: 'gov.sandbox.fee-policy.001',
    operationType: 'FEE_POLICY',
    activation: { height: 120, timeUtc: '2026-09-02T12:00:00.000Z' },
    evidence: developmentEvidence('gov.sandbox.fee-policy.001'),
  });
  packages.set(pkg.packageId, pkg);
  approvals.set(pkg.packageId, fixtureHumanApprovals(pkg));
  return {
    get(proposalId) {
      return packages.get(proposalId) ?? null;
    },
    approvals(proposalId) {
      return approvals.get(proposalId) ?? [];
    },
    saveApproval(record) {
      const current = approvals.get(record.packageId) ?? [];
      approvals.set(record.packageId, [...current, record]);
    },
  };
}

export type GovernanceRouteOptions = {
  readonly operatorToken?: string | undefined;
  readonly store?: GovernanceStore;
};

const APPROVER_ROLES = new Set(['GOVERNANCE_ADMIN', 'HUMAN_GOVERNANCE']);

export function createInternalGovernanceRoutes(options: GovernanceRouteOptions = {}): readonly RouteDefinition[] {
  const store = options.store ?? createDefaultGovernanceStore();
  const guard = (headers: Readonly<Record<string, string>>): void => {
    assertInternalOperator(headers, options.operatorToken);
  };
  const proposalIdFromParams = (params: Readonly<Record<string, string>>): string => {
    const proposalId = params.proposalId;
    if (!proposalId) {
      throw notFound('proposal id required');
    }
    return proposalId;
  };

  return Object.freeze([
    {
      method: 'GET',
      path: '/internal/v1/governance/proposals/:proposalId',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async ({ headers, params }) => {
        guard(headers);
        const proposalId = proposalIdFromParams(params);
        const pkg = store.get(proposalId);
        if (!pkg) {
          throw notFound('proposal not found');
        }
        const approvalSet = evaluateApprovals(pkg, store.approvals(proposalId));
        return {
          status: 200,
          body: {
            surface: 'INTERNAL',
            consumerSafe: false,
            proposal: pkg,
            requiredRoles: requiredRolesFor(pkg.operationType),
            approvalSet,
            publicView: publicView({ pkg, approvals: approvalSet, activation: null }),
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/internal/v1/governance/proposals/:proposalId/evidence',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async ({ headers, params }) => {
        guard(headers);
        const proposalId = proposalIdFromParams(params);
        const pkg = store.get(proposalId);
        if (!pkg) {
          throw notFound('proposal not found');
        }
        return {
          status: 200,
          body: {
            surface: 'INTERNAL',
            evidence: pkg.evidence,
            economicProof: pkg.economic ?? null,
            evidenceCommitments: Object.values(pkg.evidence),
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/internal/v1/governance/proposals/:proposalId/result',
      endpointClass: 'internal',
      requiresIdempotency: false,
      handler: async ({ headers, params }) => {
        guard(headers);
        const proposalId = proposalIdFromParams(params);
        const pkg = store.get(proposalId);
        if (!pkg) {
          throw notFound('proposal not found');
        }
        const approvalSet = evaluateApprovals(pkg, store.approvals(proposalId));
        return {
          status: 200,
          body: {
            surface: 'INTERNAL',
            finalized: approvalSet.satisfied,
            publicView: publicView({ pkg, approvals: approvalSet, activation: null }),
            mintAuthorized: false,
          },
        };
      },
    },
    {
      method: 'POST',
      path: '/internal/v1/governance/proposals/:proposalId/approve',
      endpointClass: 'internal',
      requiresIdempotency: true,
      handler: async ({ headers, params, body }) => {
        guard(headers);
        const role = headers['x-sunrey-operator-role'] ?? '';
        if (!APPROVER_ROLES.has(role)) {
          throw denied('approver role required');
        }
        const proposalId = proposalIdFromParams(params);
        const pkg = store.get(proposalId);
        if (!pkg) {
          throw notFound('proposal not found');
        }
        const payload = body as Record<string, unknown>;
        const actorId = typeof payload.actorId === 'string' ? payload.actorId : 'actor.governance.reviewer';
        const approvalRole = typeof payload.role === 'string' ? payload.role : role;
        const record = signApproval({
          actorId,
          actorKind: 'HUMAN',
          role: approvalRole as never,
          pkg,
        });
        store.saveApproval(record);
        const approvalSet = evaluateApprovals(pkg, store.approvals(proposalId));
        return {
          status: 200,
          body: {
            surface: 'INTERNAL',
            accepted: record.accepted,
            approvalSet,
            mintAuthorized: false,
          },
        };
      },
    },
    {
      method: 'POST',
      path: '/internal/v1/governance/proposals/:proposalId/reject',
      endpointClass: 'internal',
      requiresIdempotency: true,
      handler: async ({ headers, params, body }) => {
        guard(headers);
        const role = headers['x-sunrey-operator-role'] ?? '';
        if (!APPROVER_ROLES.has(role)) {
          throw denied('approver role required');
        }
        const proposalId = proposalIdFromParams(params);
        const pkg = store.get(proposalId);
        if (!pkg) {
          throw notFound('proposal not found');
        }
        const payload = body as Record<string, unknown>;
        const reason = typeof payload.reason === 'string' ? payload.reason : 'operator rejected';
        const record = signApproval({
          actorId: typeof payload.actorId === 'string' ? payload.actorId : 'actor.governance.reviewer',
          actorKind: 'HUMAN',
          role: role as never,
          pkg,
        });
        const rejected = Object.freeze({ ...record, accepted: false, rejectionReason: reason });
        store.saveApproval(rejected);
        const approvalSet = evaluateApprovals(pkg, store.approvals(proposalId));
        return {
          status: 200,
          body: {
            surface: 'INTERNAL',
            accepted: false,
            reason,
            approvalSet,
            mintAuthorized: false,
          },
        };
      },
    },
  ]);
}

const sff3SandboxCapabilitySuspend = buildOperationPackage({
  packageId: 'gov.sff3.sandbox.capability-suspend.001',
  operationType: 'FEE_POLICY',
  activation: { height: 1, timeUtc: '2099-01-01T00:00:00.000Z' },
  evidence: developmentEvidence('gov.sff3.sandbox.capability-suspend.001'),
});
const sff3SandboxCapabilitySuspendApprovals = fixtureHumanApprovals(sff3SandboxCapabilitySuspend);

export function buildSff3CapabilitySuspensionProposalBody(
  capabilityId: string,
): Readonly<Record<string, unknown>> {
  const required = requiredRolesFor(sff3SandboxCapabilitySuspend);
  const evaluation = evaluateApprovals(sff3SandboxCapabilitySuspend, sff3SandboxCapabilitySuspendApprovals);
  return Object.freeze({
    schema: 'sunrey.sff3.admin.suspension-proposal.v1',
    capabilityId,
    packageId: sff3SandboxCapabilitySuspend.packageId,
    requiredRoles: required,
    approvalsSatisfied: evaluation.satisfied,
    dualApprovalRequired: required.length > 1,
    executed: false,
    simulationOnly: true,
  });
}

function notFound(message: string): PlatformApiError {
  return new PlatformApiError({
    code: 'NOT_FOUND',
    message,
    category: 'VALIDATION',
    retryable: false,
    httpStatus: 404,
  });
}

function denied(message: string): PlatformApiError {
  return new PlatformApiError({
    code: 'AUTHORIZATION_DENIED',
    message,
    category: 'AUTHORIZATION',
    retryable: false,
    httpStatus: 403,
  });
}

/** SFF3-054 administrative control interfaces (simulation). */
export function createSff3AdministrativeRoutes(options: { readonly operatorToken?: string } = {}): readonly RouteDefinition[] {
  const guard = (headers: Readonly<Record<string, string>>) => assertInternalOperator(headers, options.operatorToken);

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
        return {
          status: 200,
          body: sff3AdminProductionGuardBody(),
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
        return {
          status: 200,
          body: buildSff3CapabilitySuspensionProposalBody(record.capabilityId ?? 'unknown'),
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
