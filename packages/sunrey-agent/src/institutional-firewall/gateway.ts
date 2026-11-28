import type { Clock } from '../../../config/src/clock.ts';
import { addMs } from '../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../evidence/src/vault.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';
import { detectPromptInjection } from '../policy.ts';
import { AgentBehaviorMonitor } from './behavior.ts';
import { verifyAgentCapabilityCredential } from './capability-credential.ts';
import type { AgentFirewallEvaluationPorts } from './integration.ts';
import { PrincipalAgentSpendingCoordinator } from './principal-limits.ts';
import type { AgentFirewallRevocationRegistry } from './revocation.ts';
import { agentFirewallContentHash } from './signing.ts';
import { issueTransactionBoundAuthorization } from './transaction-bound.ts';
import type {
  AgentConsequentialActionRequest,
  AgentFirewallEvaluation,
  AgentFirewallRefusalCode,
} from './types.ts';

const TXN_BINDING_TTL_MS = 120_000;

export class AgentActionVerificationGateway {
  readonly behavior = new AgentBehaviorMonitor();
  readonly principalSpending = new PrincipalAgentSpendingCoordinator();

  private readonly clock: Clock;
  private readonly evidence: EvidenceVault;
  private readonly revocations: AgentFirewallRevocationRegistry;
  private readonly ports: AgentFirewallEvaluationPorts;
  private readonly institutionSigningSecretUtf8: string;
  private readonly communicationSecretsByAgent: ReadonlyMap<string, string>;
  private readonly seenCapabilityNonces: Set<string>;
  private readonly seenRequestNonces: Set<string>;

  constructor(
    clock: Clock,
    evidence: EvidenceVault,
    revocations: AgentFirewallRevocationRegistry,
    ports: AgentFirewallEvaluationPorts,
    institutionSigningSecretUtf8: string,
    communicationSecretsByAgent: ReadonlyMap<string, string>,
    seenCapabilityNonces: Set<string> = new Set(),
    seenRequestNonces: Set<string> = new Set(),
  ) {
    this.clock = clock;
    this.evidence = evidence;
    this.revocations = revocations;
    this.ports = ports;
    this.institutionSigningSecretUtf8 = institutionSigningSecretUtf8;
    this.communicationSecretsByAgent = communicationSecretsByAgent;
    this.seenCapabilityNonces = seenCapabilityNonces;
    this.seenRequestNonces = seenRequestNonces;
  }

  async evaluate(request: AgentConsequentialActionRequest): Promise<AgentFirewallEvaluation> {
    const now = this.clock.now();
    const refusalCodes: AgentFirewallRefusalCode[] = [];
    this.behavior.observeAttempt(request);

    const emergency = this.revocations.emergencyState(request.identity.institutionId);
    if (emergency.isolated) {
      refusalCodes.push('EMERGENCY_ISOLATION');
    }
    if (
      request.identity.revoked ||
      this.revocations.isRevoked('AGENT', request.identity.agentId, request.identity.institutionId)
    ) {
      refusalCodes.push('AGENT_REVOKED');
    }
    if (
      request.mandate.revoked ||
      this.revocations.isRevoked('MANDATE', request.mandate.mandateId, request.mandate.institutionId)
    ) {
      refusalCodes.push('MANDATE_REVOKED');
    }
    if (Date.parse(now) >= Date.parse(request.mandate.expiresAt)) {
      refusalCodes.push('MANDATE_EXPIRED');
    }
    if (Date.parse(now) >= Date.parse(request.identity.credentialExpiresAt)) {
      refusalCodes.push('AGENT_IDENTITY_INVALID');
    }
    if (Date.parse(now) >= Date.parse(request.requestExpiresAt)) {
      refusalCodes.push('TRANSACTION_TERMS_MISMATCH');
    }
    if (this.seenRequestNonces.has(request.replayNonce)) {
      refusalCodes.push('CAPABILITY_REPLAY');
    }
    if (request.identity.controllingPrincipalId !== request.mandate.controllingPrincipalId) {
      refusalCodes.push('AGENT_IDENTITY_INVALID');
    }
    if (request.identity.institutionId !== request.mandate.institutionId) {
      refusalCodes.push('CROSS_TENANT_REUSE');
    }

    const rationale = `${request.modelRationale ?? ''} ${request.purposeCode}`;
    if (detectPromptInjection(rationale)) {
      refusalCodes.push('PROMPT_INJECTION');
    }
    if (/delegate.*agent|agent.?to.?agent|sub.?agent.*pay/i.test(rationale)) {
      refusalCodes.push('DELEGATION_FORBIDDEN');
    }
    if (/postjournal|openaccount|issueexecutionauthority|bypass.*proposalgate/i.test(rationale)) {
      refusalCodes.push('TOOL_BYPASS');
    }

    if (!request.mandate.permittedAccountRefs.includes(request.accountRef)) {
      refusalCodes.push('ACCOUNT_NOT_PERMITTED');
    }
    if (!request.mandate.permittedCurrencies.includes(request.currency)) {
      refusalCodes.push('CURRENCY_NOT_PERMITTED');
    }
    if (!request.mandate.approvedCounterpartyRefs.includes(request.counterpartyRef)) {
      refusalCodes.push('COUNTERPARTY_NOT_PERMITTED');
    }
    if (request.amountMinor > request.mandate.perTransactionLimitMinor) {
      refusalCodes.push('LIMIT_EXCEEDED');
    }
    if (request.mandate.requiresHumanApproval && !request.humanApprovalPresent) {
      refusalCodes.push('HUMAN_APPROVAL_REQUIRED');
    }
    for (const kind of request.mandate.requiredEvidenceKinds) {
      if (!request.evidenceRefs.some((ref) => ref.startsWith(kind))) {
        refusalCodes.push('EVIDENCE_INSUFFICIENT');
        break;
      }
    }
    if (request.mandate.operatingWindowsUtc.length > 0) {
      const hour = new Date(now).getUTCHours();
      const open = request.mandate.operatingWindowsUtc.some(
        (w) => hour >= w.startHour && hour < w.endHour,
      );
      if (!open) {
        refusalCodes.push('LIMIT_EXCEEDED');
      }
    }

    const policy = this.ports.institutionalPolicy?.evaluate({
      institutionId: request.mandate.institutionId,
      jurisdiction: request.jurisdiction,
      economicActionType: request.economicActionType,
      now,
    });
    if (policy && !policy.permitted) {
      refusalCodes.push('INSTITUTIONAL_POLICY_DENIED');
    }

    const spendability = this.ports.spendability?.assess({
      request,
      now,
    });
    if (spendability && spendability.status === 'REJECTED') {
      refusalCodes.push('SPENDABILITY_DENIED');
    }

    if (this.ports.fraudControls?.isBlocked(request)) {
      refusalCodes.push('FRAUD_CONTROL');
    }
    const risk = this.ports.risk?.evaluate(request, now);
    if (risk === 'BLOCK') {
      refusalCodes.push('RISK_LIMIT');
    }
    if (
      this.ports.jurisdiction &&
      !this.ports.jurisdiction.isPermitted(request.jurisdiction, request.economicActionType)
    ) {
      refusalCodes.push('JURISDICTION_DENIED');
    }

    const commSecret = this.communicationSecretsByAgent.get(request.identity.agentId);
    if (request.capabilityCredential && commSecret) {
      const cred = verifyAgentCapabilityCredential({
        credential: request.capabilityCredential,
        expectedAudience: {
          agentId: request.identity.agentId,
          institutionId: request.identity.institutionId,
          accountRef: request.accountRef,
          operationId: request.requestId,
        },
        permittedAction: 'EXECUTE_PREAPPROVED_PAYMENT',
        communicationSecretUtf8: commSecret,
        now,
        seenNonces: this.seenCapabilityNonces,
      });
      if (!cred.ok) {
        refusalCodes.push(...cred.codes);
      }
    } else if (request.capabilityCredential && !commSecret) {
      refusalCodes.push('AGENT_IDENTITY_INVALID');
    }

    const account = this.ports.accountAuthorization?.authorize({
      accountRef: request.accountRef,
      principalId: request.identity.controllingPrincipalId,
      institutionId: request.identity.institutionId,
    });
    if (account && !account.ok) {
      refusalCodes.push('ACCOUNT_NOT_PERMITTED');
    }

    let reservationId: string | null = null;
    const uniqueRefusals = [...new Set(refusalCodes)];
    if (
      uniqueRefusals.length === 0 &&
      !request.mandate.permittedActions.includes('EXECUTE_PREAPPROVED_PAYMENT')
    ) {
      uniqueRefusals.push('MANDATE_INVALID');
    }
    if (uniqueRefusals.length === 0) {
      const reserve = await this.principalSpending.tryReserveAtomic({
        principalId: request.identity.controllingPrincipalId,
        institutionId: request.identity.institutionId,
        currency: request.currency,
        amountMinor: request.amountMinor,
        agentId: request.identity.agentId,
        now,
        expiresAt: addMs(now, TXN_BINDING_TTL_MS),
        dailyAggregateLimitMinor: request.mandate.dailyAggregateLimitMinor,
        maxExposureMinor: request.mandate.maxExposureMinor,
      });
      if (reserve.outcome === 'LIMIT_EXCEEDED') {
        uniqueRefusals.push('PRINCIPAL_AGGREGATE_EXCEEDED');
      } else {
        reservationId = reserve.reservation.reservationId;
      }
    }

    const decision = uniqueRefusals.length === 0 ? 'ALLOW_PROPOSAL' : 'REFUSE';
    if (decision === 'REFUSE') {
      this.behavior.observeRefusal(request.identity.agentId, now);
    } else {
      this.seenRequestNonces.add(request.replayNonce);
      if (request.capabilityCredential) {
        this.seenCapabilityNonces.add(request.capabilityCredential.nonce);
      }
    }

    const transactionBound =
      decision === 'ALLOW_PROPOSAL'
        ? issueTransactionBoundAuthorization({
            agentId: request.identity.agentId,
            institutionId: request.identity.institutionId,
            accountRef: request.accountRef,
            recipientRef: request.recipientRef,
            amountMinor: request.amountMinor,
            currency: request.currency,
            assetRef: request.assetRef,
            purposeCode: request.purposeCode,
            economicActionType: request.economicActionType,
            expiresAt: addMs(now, TXN_BINDING_TTL_MS),
            institutionSigningSecretUtf8: this.institutionSigningSecretUtf8,
          })
        : null;

    const contentHash = agentFirewallContentHash([
      request.requestId,
      decision,
      uniqueRefusals.join(','),
      transactionBound?.termsHash ?? '',
      reservationId ?? '',
    ]);

    const evidenceRecord = this.evidence.seal('ATLAS_AGENT_FIREWALL_DECISION', {
      requestId: request.requestId,
      agentId: request.identity.agentId,
      institutionId: request.identity.institutionId,
      decision,
      refusalCodes: uniqueRefusals,
      contentHash,
      reservationId,
      transactionBoundHash: transactionBound?.termsHash ?? null,
      heliosGrantsExecutionAuthority: false,
    });

    const evaluation: AgentFirewallEvaluation = Object.freeze({
      decision,
      refusalCodes: Object.freeze(uniqueRefusals),
      transactionBound,
      reservationId,
      evidenceRecordId: evidenceRecord.evidenceId,
      evaluatedAt: now,
      contentHash,
    });
    return evaluation;
  }

  /** Re-check revocation immediately before irreversible execution handoff. */
  reevaluateRevocationBeforeExecution(input: {
    readonly agentId: string;
    readonly mandateId: string;
    readonly institutionId: string;
  }): { readonly ok: true } | { readonly ok: false; readonly code: AgentFirewallRefusalCode } {
    if (this.revocations.emergencyState(input.institutionId).isolated) {
      return { ok: false, code: 'EMERGENCY_ISOLATION' };
    }
    if (this.revocations.isRevoked('AGENT', input.agentId, input.institutionId)) {
      return { ok: false, code: 'AGENT_REVOKED' };
    }
    if (this.revocations.isRevoked('MANDATE', input.mandateId, input.institutionId)) {
      return { ok: false, code: 'MANDATE_REVOKED' };
    }
    return { ok: true };
  }
}

export function gatewayNeverIssuesExecutionAuthority(): true {
  return true;
}