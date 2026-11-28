/**
 * Authorized institutional administration API catalog (simulation).
 * Served from services/api internal orchestration; IMPC evaluates only.
 */
export const INSTITUTIONAL_POLICY_ADMIN_ROUTES = [
  'POST /internal/v1/institutions/:institutionId/policies',
  'POST /internal/v1/institutions/:institutionId/policies/:recordId/validate',
  'POST /internal/v1/institutions/:institutionId/policies/:recordId/submit',
  'POST /internal/v1/institutions/:institutionId/policies/:recordId/approve',
  'POST /internal/v1/institutions/:institutionId/policies/:recordId/activate',
  'POST /internal/v1/institutions/:institutionId/policies/:recordId/revoke',
  'POST /internal/v1/institutions/:institutionId/policies/:recordId/simulate',
  'POST /internal/v1/institutions/:institutionId/policies/:recordId/rollback',
  'GET /internal/v1/institutions/:institutionId/policies/active',
] as const;

export const INSTITUTIONAL_POLICY_ADMIN_POSTURE = Object.freeze({
  simulationOnly: true,
  issuesExecutionAuthority: false,
  mutatesLedger: false,
  agentSelfApproval: false,
});