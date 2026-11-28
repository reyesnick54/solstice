import type { UtcInstant } from '../../../../domain/src/time.ts';
import type { InstitutionalPolicyEvaluationResult, PolicyVersionCommitment } from './types.ts';

/**
 * Read-only integration ports for ATLAS adjacent systems. IMPC does not
 * mutate ledger state or issue Execution Authority through these adapters.
 */
export type AtlasInstitutionalIntegrationGatewayPort = {
  readonly publishPolicyCommitment: (commitment: PolicyVersionCommitment) => void;
};

export type CryptographicLedgerTwinPort = {
  readonly anchorPolicyHash: (input: { readonly policyHash: string; readonly at: UtcInstant }) => string;
};

export type EvidenceVerificationEnginePort = {
  readonly verifyStandards: (refs: readonly string[], at: UtcInstant) => { readonly ok: boolean; readonly reasons: readonly string[] };
};

export type EvidenceGatedSpendabilityPort = {
  readonly evaluateSpendability: (input: {
    readonly commitment: PolicyVersionCommitment;
    readonly at: UtcInstant;
  }) => { readonly spendable: boolean; readonly reasons: readonly string[] };
};

export type HeliosReadOnlyPlanningPort = {
  readonly describePolicyConstraints: (institutionId: string) => { readonly readOnly: true; readonly summary: string };
};

export type ImpcIntegrationBundle = {
  readonly atlasGateway?: AtlasInstitutionalIntegrationGatewayPort;
  readonly ledgerTwin?: CryptographicLedgerTwinPort;
  readonly evidenceVerification?: EvidenceVerificationEnginePort;
  readonly spendability?: EvidenceGatedSpendabilityPort;
  readonly heliosPlanning?: HeliosReadOnlyPlanningPort;
};

export function sealInstitutionalDecision(
  bundle: ImpcIntegrationBundle,
  result: InstitutionalPolicyEvaluationResult,
): void {
  if (!result.policyCommitment) {
    return;
  }
  bundle.atlasGateway?.publishPolicyCommitment(result.policyCommitment);
  bundle.ledgerTwin?.anchorPolicyHash({
    policyHash: result.policyCommitment.contentHash,
    at: result.policyCommitment.committedAt,
  });
  bundle.evidenceVerification?.verifyStandards(result.policyCommitment.evidenceStandardRefs, result.policyCommitment.committedAt);
}