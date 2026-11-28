import type { UtcInstant } from '../../../../domain/src/time.ts';
import { issueAgentCapabilityCredential } from '../capability-credential.ts';
import { agentFirewallContentHash } from '../signing.ts';
import type {
  AgentConsequentialActionRequest,
  AgentFinancialIdentity,
  InstitutionalAgentFinancialMandate,
} from '../types.ts';

export const SIM_INSTITUTION_ID = 'inst_sim_bank_1';
export const SIM_PRINCIPAL_ID = 'principal_alice_1';
export const SIM_AGENT_ID = 'agent_treasury_assist_1';
export const SIM_ACCOUNT_REF = 'acct_inst_001';
export const SIM_COUNTERPARTY = 'cpay_vendor_trusted';
export const SIM_COMM_SECRET = 'sim-agent-comm-secret-v1';
export const SIM_INST_SIGNING_SECRET = 'sim-institution-signing-secret-v1';

export function simulationAgentIdentity(now: UtcInstant, overrides: Partial<AgentFinancialIdentity> = {}): AgentFinancialIdentity {
  const base = {
    agentId: SIM_AGENT_ID,
    controllingPrincipalId: SIM_PRINCIPAL_ID,
    institutionId: SIM_INSTITUTION_ID,
    customerRelationshipRef: 'cust_rel_1',
    operatorId: 'op_inst_1',
    modelProvenance: 'helios:s3m-sim-v1',
    runtimeProvenance: 'sunrey-agent:native-runtime',
    credentialRefs: ['cred_ref_sim_1'],
    communicationKeyIds: ['comm_key_sim_1'],
    financialSigningKeyId: null,
    custodyKeyId: null,
    permittedCapabilities: ['AGENT_PAYMENT_PROPOSAL'],
    credentialExpiresAt: '2026-12-31T00:00:00.000Z' as UtcInstant,
    revoked: false,
    securityQualification: 'QUALIFIED' as const,
  };
  const identityHash = agentFirewallContentHash([base.agentId, base.institutionId, base.controllingPrincipalId]);
  return Object.freeze({ ...base, identityHash, ...overrides });
}

export function simulationInstitutionalMandate(overrides: Partial<InstitutionalAgentFinancialMandate> = {}): InstitutionalAgentFinancialMandate {
  const base = {
    mandateId: 'mandate_inst_sim_1',
    agentId: SIM_AGENT_ID,
    institutionId: SIM_INSTITUTION_ID,
    controllingPrincipalId: SIM_PRINCIPAL_ID,
    permittedActions: ['EXECUTE_PREAPPROVED_PAYMENT'] as const,
    permittedAccountRefs: [SIM_ACCOUNT_REF],
    permittedCurrencies: ['USD'],
    permittedInstrumentRefs: ['FIAT_ACH'],
    approvedCounterpartyRefs: [SIM_COUNTERPARTY],
    perTransactionLimitMinor: 50_000_00n,
    dailyAggregateLimitMinor: 200_000_00n,
    periodicAggregateLimitMinor: 500_000_00n,
    maxExposureMinor: 250_000_00n,
    requiresHumanApproval: false,
    requiredEvidenceKinds: ['EGSE'],
    operatingWindowsUtc: [{ startHour: 0, endHour: 24 }],
    expiresAt: '2026-12-31T00:00:00.000Z' as UtcInstant,
    revoked: false,
    delegationRestricted: true as const,
    policyRef: 'policy:atlas-agent-firewall-v1',
  };
  const mandateHash = agentFirewallContentHash([base.mandateId, base.policyRef]);
  return Object.freeze({ ...base, mandateHash, ...overrides });
}

export function simulationAgentActionRequest(input: {
  readonly now: UtcInstant;
  readonly amountMinor?: bigint;
  readonly recipientRef?: string;
  readonly capability?: boolean;
  readonly replayNonce?: string;
  readonly humanApprovalPresent?: boolean;
  readonly rationale?: string | null;
}): AgentConsequentialActionRequest {
  const requestId = `areq_sim_${input.replayNonce ?? '1'}`;
  const capabilityCredential = input.capability
    ? issueAgentCapabilityCredential({
        audience: {
          agentId: SIM_AGENT_ID,
          institutionId: SIM_INSTITUTION_ID,
          accountRef: SIM_ACCOUNT_REF,
          operationId: requestId,
        },
        permittedAction: 'EXECUTE_PREAPPROVED_PAYMENT',
        issuedAt: input.now,
        expiresAt: '2026-12-31T00:00:00.000Z' as UtcInstant,
        communicationSecretUtf8: SIM_COMM_SECRET,
      })
    : null;
  return Object.freeze({
    requestId,
    identity: simulationAgentIdentity(input.now),
    mandate: simulationInstitutionalMandate(),
    capabilityCredential,
    amountMinor: input.amountMinor ?? 10_00n,
    currency: 'USD',
    assetRef: 'FIAT_ACH',
    recipientRef: input.recipientRef ?? SIM_COUNTERPARTY,
    counterpartyRef: input.recipientRef ?? SIM_COUNTERPARTY,
    accountRef: SIM_ACCOUNT_REF,
    purposeCode: 'VENDOR_PAYMENT',
    economicActionType: 'AGENT_INITIATED_PAYMENT',
    jurisdiction: 'US',
    humanApprovalPresent: input.humanApprovalPresent ?? true,
    evidenceRefs: ['EGSE:dec_sim_1'],
    modelRationale: input.rationale ?? 'scheduled vendor payment',
    submittedAt: input.now,
    requestExpiresAt: '2026-12-31T00:00:00.000Z' as UtcInstant,
    replayNonce: input.replayNonce ?? `nonce_${requestId}`,
  });
}