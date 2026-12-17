import type { ReyBeamWormEvidenceRecord } from './types.ts';
import { isReyBeamScopedDurableKind, isReyBeamTransferKernelDecision } from './index-keys.ts';

function payloadRecord(payload: unknown): Record<string, unknown> {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    return {};
  }
  return payload as Record<string, unknown>;
}

function kernelStatusOf(record: ReyBeamWormEvidenceRecord): string | null {
  const payload = payloadRecord(record.payload);
  if (typeof payload.status === 'string') {
    return payload.status;
  }
  if (record.kind.endsWith('_KERNEL_REFUSED') || record.kind.endsWith('_POSTED')) {
    return record.kind.endsWith('_POSTED') ? 'ALLOW' : 'REFUSED';
  }
  return null;
}

function postedFromRecord(record: ReyBeamWormEvidenceRecord): boolean {
  const payload = payloadRecord(record.payload);
  if (payload.posted === true) {
    return true;
  }
  if (record.kind.endsWith('_POSTED')) {
    return true;
  }
  if (record.kind === 'KERNEL_DECISION') {
    return payload.status === 'ALLOW' && payload.executionAuthorityId !== null;
  }
  return false;
}

export function jurisdictionFromRecord(record: ReyBeamWormEvidenceRecord): string | null {
  const payload = payloadRecord(record.payload);
  if (typeof payload.jurisdiction === 'string') {
    return payload.jurisdiction;
  }
  const policy = payload.policy;
  if (policy !== null && typeof policy === 'object' && !Array.isArray(policy)) {
    const jurisdiction = (policy as Record<string, unknown>).jurisdiction;
    if (typeof jurisdiction === 'string') {
      return jurisdiction;
    }
  }
  return null;
}

export function policyVersionFromRecord(record: ReyBeamWormEvidenceRecord): string | null {
  const payload = payloadRecord(record.payload);
  if (typeof payload.policyVersion === 'string') {
    return payload.policyVersion;
  }
  const policy = payload.policy;
  if (policy !== null && typeof policy === 'object' && !Array.isArray(policy)) {
    const row = policy as Record<string, unknown>;
    if (typeof row.versionId === 'string') {
      return row.versionId;
    }
    if (typeof row.packVersion === 'string') {
      return row.packVersion;
    }
  }
  return null;
}

export function settlementPostedFromRecord(record: ReyBeamWormEvidenceRecord): boolean {
  return postedFromRecord(record);
}

export function kernelStatusFromRecord(record: ReyBeamWormEvidenceRecord): string | null {
  return kernelStatusOf(record);
}

export function permissionNarrativeForRecord(record: ReyBeamWormEvidenceRecord): string {
  const payload = payloadRecord(record.payload);
  if (isReyBeamTransferKernelDecision(record)) {
    const status = typeof payload.status === 'string' ? payload.status : 'UNKNOWN';
    const decidedAt = typeof payload.decidedAt === 'string' ? payload.decidedAt : record.sealedAt;
    const jurisdiction = jurisdictionFromRecord(record) ?? 'unspecified';
    const policyVersion = policyVersionFromRecord(record) ?? 'unspecified';
    return `Compliance Kernel ${status} ReyBeam offline transfer at ${decidedAt}; policy ${policyVersion} in ${jurisdiction}; six proofs sealed.`;
  }
  if (record.kind === 'KERNEL_DECISION') {
    const status = typeof payload.status === 'string' ? payload.status : 'UNKNOWN';
    return `Compliance Kernel decision ${status} at ${record.sealedAt}.`;
  }
  if (record.kind.endsWith('_KERNEL_REFUSED')) {
    const status = typeof payload.status === 'string' ? payload.status : 'REFUSED';
    return `Settlement refused: Kernel ${status}; ledger posted=false.`;
  }
  if (record.kind.endsWith('_POSTED')) {
    const journalId = typeof payload.journalId === 'string' ? payload.journalId : 'unknown';
    return `Ledger journal ${journalId} posted under verified Execution Authority.`;
  }
  if (isReyBeamScopedDurableKind(record.kind)) {
    return `ReyBeam durable observation ${record.kind} at ${record.sealedAt}.`;
  }
  return `Evidence ${record.kind} sealed at ${record.sealedAt}.`;
}