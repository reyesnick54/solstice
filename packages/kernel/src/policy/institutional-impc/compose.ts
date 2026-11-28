import { DECISION_RANK, type DecisionStatus } from '../../../../permissions/src/decision.ts';
import { MANDATORY_POLICY_LAYERS } from './taxonomy.ts';
import type { InstitutionalPolicyEvaluationResult, LayerDecision } from './types.ts';
import type { PolicyEvaluationResult } from '../types.ts';

function escalate(current: DecisionStatus, next: DecisionStatus): DecisionStatus {
  return DECISION_RANK[next] > DECISION_RANK[current] ? next : current;
}

export function composeMandatoryLayers(input: {
  readonly protocolDecision: DecisionStatus;
  readonly jurisdictionalDecision: DecisionStatus;
  readonly platformComplianceDecision: DecisionStatus;
  readonly institutionalResult: InstitutionalPolicyEvaluationResult;
  readonly customerMandateDecision: DecisionStatus;
  readonly transactionRiskDecision: DecisionStatus;
  readonly executionAuthorityGate: DecisionStatus;
  readonly institutionalPolicyHash: string | null;
  readonly institutionalPolicyVersion: string | null;
}): InstitutionalPolicyEvaluationResult {
  const layers: LayerDecision[] = [
    layer('SUNREY_PROTOCOL', input.protocolDecision, null, null),
    layer('JURISDICTIONAL', input.jurisdictionalDecision, null, null),
    layer('PLATFORM_COMPLIANCE', input.platformComplianceDecision, null, null),
    layer(
      'INSTITUTIONAL_OPERATING',
      input.institutionalResult.decision,
      input.institutionalPolicyVersion,
      input.institutionalPolicyHash,
    ),
    layer('CUSTOMER_MANDATE', input.customerMandateDecision, null, null),
    layer('TRANSACTION_RISK', input.transactionRiskDecision, null, null),
    layer('EXECUTION_AUTHORITY_CONDITIONS', input.executionAuthorityGate, null, null),
  ];

  let combined: DecisionStatus = 'ALLOW';
  const reasonCodes = [...input.institutionalResult.reasonCodes];

  for (const l of layers) {
    combined = escalate(combined, l.decision);
    if (l.decision !== 'ALLOW') {
      for (const code of l.reasonCodes) {
        if (!reasonCodes.includes(code as never)) {
          reasonCodes.push(code as never);
        }
      }
    }
  }

  if (
    input.institutionalResult.decision === 'ALLOW' &&
    (input.protocolDecision !== 'ALLOW' ||
      input.jurisdictionalDecision !== 'ALLOW' ||
      input.platformComplianceDecision !== 'ALLOW')
  ) {
    reasonCodes.push('IMPC_MANDATORY_LAYER_BLOCK');
    combined = escalate(combined, 'BLOCK');
  }

  return Object.freeze({
    ...input.institutionalResult,
    decision: combined,
    reasonCodes: Object.freeze(reasonCodes),
    layerDecisions: Object.freeze(layers),
  });
}

function layer(
  layerName: (typeof MANDATORY_POLICY_LAYERS)[number],
  decision: DecisionStatus,
  policyVersion: string | null,
  policyHash: string | null,
): LayerDecision {
  return Object.freeze({
    layer: layerName,
    decision,
    reasonCodes: decision === 'ALLOW' ? [] : [`${layerName}_DENY`],
    policyVersion,
    policyHash,
  });
}

export function mapKernelPolicyToLayer(kernelPolicy: PolicyEvaluationResult): DecisionStatus {
  return kernelPolicy.decision;
}