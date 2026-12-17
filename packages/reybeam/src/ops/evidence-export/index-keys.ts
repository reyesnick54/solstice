import { REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE } from '../../settlement/offline-transfer.ts';
import { EVIDENCE_KIND_REYBEAM } from '../../durable/taxonomy.ts';
import type { ReyBeamEvidenceIndexKeys, ReyBeamWormEvidenceRecord } from './types.ts';

function asNonEmptyStrings(values: readonly (string | null | undefined)[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    if (typeof value === 'string' && value.length > 0 && !out.includes(value)) {
      out.push(value);
    }
  }
  return out;
}

function readPayloadRecord(payload: unknown): Record<string, unknown> | null {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }
  return payload as Record<string, unknown>;
}

function readPolicy(payload: Record<string, unknown>): Record<string, unknown> | null {
  const policy = payload.policy;
  if (policy === null || typeof policy !== 'object' || Array.isArray(policy)) {
    return null;
  }
  return policy as Record<string, unknown>;
}

function collectTransactionIds(payload: Record<string, unknown>): string[] {
  const policy = readPolicy(payload);
  return asNonEmptyStrings([
    typeof payload.intentId === 'string' ? payload.intentId : undefined,
    typeof payload.intent_id === 'string' ? payload.intent_id : undefined,
    typeof payload.transactionId === 'string' ? payload.transactionId : undefined,
    typeof payload.reference === 'string' ? payload.reference : undefined,
    typeof payload.correlationId === 'string' ? payload.correlationId : undefined,
    policy && typeof policy.intentId === 'string' ? policy.intentId : undefined,
  ]);
}

function collectCustomerIds(payload: Record<string, unknown>): string[] {
  return asNonEmptyStrings([
    typeof payload.customerId === 'string' ? payload.customerId : undefined,
    typeof payload.customer_id === 'string' ? payload.customer_id : undefined,
    typeof payload.ownerId === 'string' ? payload.ownerId : undefined,
  ]);
}

function collectJurisdictions(payload: Record<string, unknown>): string[] {
  const policy = readPolicy(payload);
  return asNonEmptyStrings([
    typeof payload.jurisdiction === 'string' ? payload.jurisdiction : undefined,
    policy && typeof policy.jurisdiction === 'string' ? policy.jurisdiction : undefined,
  ]);
}

function collectPolicyVersions(payload: Record<string, unknown>): string[] {
  const policy = readPolicy(payload);
  return asNonEmptyStrings([
    typeof payload.policyVersion === 'string' ? payload.policyVersion : undefined,
    typeof payload.policy_version === 'string' ? payload.policy_version : undefined,
    policy && typeof policy.versionId === 'string' ? policy.versionId : undefined,
    policy && typeof policy.packVersion === 'string' ? policy.packVersion : undefined,
  ]);
}

function collectObjectKeys(payload: Record<string, unknown>): string[] {
  return asNonEmptyStrings([
    typeof payload.object_key === 'string' ? payload.object_key : undefined,
    typeof payload.objectKey === 'string' ? payload.objectKey : undefined,
  ]);
}

function collectObjectIds(payload: Record<string, unknown>): string[] {
  return asNonEmptyStrings([
    typeof payload.object_id === 'string' ? payload.object_id : undefined,
    typeof payload.objectId === 'string' ? payload.objectId : undefined,
  ]);
}

function referencedEvidenceIds(payload: Record<string, unknown>): string[] {
  return asNonEmptyStrings([
    typeof payload.kernelEvidenceId === 'string' ? payload.kernelEvidenceId : undefined,
    typeof payload.evidence_record_id === 'string' ? payload.evidence_record_id : undefined,
    typeof payload.evidenceRecordId === 'string' ? payload.evidenceRecordId : undefined,
    typeof payload.causationId === 'string' ? payload.causationId : undefined,
  ]);
}

/**
 * Derives auditor index dimensions from one WORM evidence record payload.
 */
export function extractReyBeamEvidenceIndexKeys(record: ReyBeamWormEvidenceRecord): ReyBeamEvidenceIndexKeys {
  const payload = readPayloadRecord(record.payload) ?? {};
  return Object.freeze({
    evidenceId: record.evidenceId,
    customerIds: Object.freeze(collectCustomerIds(payload)),
    transactionIds: Object.freeze(collectTransactionIds(payload)),
    jurisdictions: Object.freeze(collectJurisdictions(payload)),
    policyVersions: Object.freeze(collectPolicyVersions(payload)),
    objectKeys: Object.freeze(collectObjectKeys(payload)),
    objectIds: Object.freeze(collectObjectIds(payload)),
    referencedEvidenceIds: Object.freeze(referencedEvidenceIds(payload)),
  });
}

export function isReyBeamTransferKernelDecision(record: ReyBeamWormEvidenceRecord): boolean {
  if (record.kind !== 'KERNEL_DECISION') {
    return false;
  }
  const payload = readPayloadRecord(record.payload);
  if (!payload) {
    return false;
  }
  return payload.actionType === REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE;
}

export function isReyBeamScopedDurableKind(kind: string): boolean {
  return kind.startsWith(`${EVIDENCE_KIND_REYBEAM}:`);
}