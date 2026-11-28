import { createHash } from 'node:crypto';

import { CLOSED_NATIVE_ECONOMY_REFERENCE, CLOSED_NATIVE_ECONOMY_SCHEMA, type ClosedNativeAdmissionRefusal } from './types.ts';

export const CLOSED_NATIVE_CONFIG_KINDS = [
  'ALLOWLIST_AMENDMENT',
  'SETTLEMENT_INSTRUMENT_ADD',
  'SETTLEMENT_INSTRUMENT_REVOKE',
  'QUARANTINE_RELEASE',
] as const;
export type ClosedNativeConfigKind = (typeof CLOSED_NATIVE_CONFIG_KINDS)[number];

export type ClosedNativeGovernanceEvidence = {
  readonly schema: typeof CLOSED_NATIVE_ECONOMY_SCHEMA;
  readonly reference: typeof CLOSED_NATIVE_ECONOMY_REFERENCE;
  readonly decisionId: string;
  readonly configKind: ClosedNativeConfigKind;
  readonly payloadHash: string;
  readonly authorizedBy: 'HUMAN_GOVERNANCE';
  readonly aiApproved: false;
  readonly multiParty: true;
  readonly effectiveAtUtc: string;
};

export type ClosedNativeGovernanceDecision =
  | { readonly ok: true; readonly evidence: ClosedNativeGovernanceEvidence }
  | { readonly ok: false; readonly code: ClosedNativeAdmissionRefusal };

function hashPayload(payload: unknown): string {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

export function evaluateClosedNativeGovernanceChange(input: {
  readonly configKind: ClosedNativeConfigKind;
  readonly payload: unknown;
  readonly evidence?: Partial<ClosedNativeGovernanceEvidence>;
}): ClosedNativeGovernanceDecision {
  const required = input.evidence;
  if (!required?.decisionId || !required.effectiveAtUtc) {
    return { ok: false, code: 'GOVERNANCE_APPROVAL_MISSING' };
  }
  if ((required as { readonly aiApproved?: boolean }).aiApproved === true) {
    return { ok: false, code: 'GOVERNANCE_APPROVAL_MISSING' };
  }
  if (required.authorizedBy !== 'HUMAN_GOVERNANCE' || required.multiParty !== true) {
    return { ok: false, code: 'GOVERNANCE_APPROVAL_MISSING' };
  }
  const evidence: ClosedNativeGovernanceEvidence = Object.freeze({
    schema: CLOSED_NATIVE_ECONOMY_SCHEMA,
    reference: CLOSED_NATIVE_ECONOMY_REFERENCE,
    decisionId: required.decisionId,
    configKind: input.configKind,
    payloadHash: hashPayload(input.payload),
    authorizedBy: 'HUMAN_GOVERNANCE',
    aiApproved: false,
    multiParty: true,
    effectiveAtUtc: required.effectiveAtUtc,
  });
  return { ok: true, evidence };
}