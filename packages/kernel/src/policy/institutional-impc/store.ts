import { randomUUID } from 'node:crypto';

import type { UtcInstant } from '../../../../domain/src/time.ts';
import { compareUtc } from '../version.ts';
import { compileInstitutionalPolicy } from './compile.ts';
import type { InstitutionalPolicyLifecycle } from './taxonomy.ts';
import type { CompiledInstitutionalPolicy, InstitutionalPolicyManifest, InstitutionalPolicyRecord } from './types.ts';
import { validateInstitutionalPolicyManifest } from './validate.ts';
import { hashCanonical } from '../hash.ts';

const ACTIVATION_ALLOWED_FROM: readonly InstitutionalPolicyLifecycle[] = [
  'APPROVED',
  'SCHEDULED',
  'SUSPENDED',
];

const TRANSITIONS: Readonly<Record<InstitutionalPolicyLifecycle, readonly InstitutionalPolicyLifecycle[]>> = {
  DRAFT: ['VALIDATED', 'REVOKED'],
  VALIDATED: ['PENDING_APPROVAL', 'DRAFT', 'REVOKED'],
  PENDING_APPROVAL: ['APPROVED', 'DRAFT', 'REVOKED'],
  APPROVED: ['SCHEDULED', 'ACTIVE', 'REVOKED'],
  SCHEDULED: ['ACTIVE', 'REVOKED'],
  ACTIVE: ['SUSPENDED', 'SUPERSEDED', 'REVOKED', 'EXPIRED'],
  SUSPENDED: ['ACTIVE', 'REVOKED', 'SUPERSEDED'],
  SUPERSEDED: [],
  REVOKED: [],
  EXPIRED: [],
};

export class InstitutionalPolicyStore {
  private readonly records = new Map<string, InstitutionalPolicyRecord>();
  private readonly activeByInstitution = new Map<string, string>();

  createDraft(manifest: InstitutionalPolicyManifest, at: UtcInstant): InstitutionalPolicyRecord {
    const validation = validateInstitutionalPolicyManifest(manifest);
    if (!validation.ok) {
      throw new Error(validation.details.join('; '));
    }
    const recordId = randomUUID();
    const record: InstitutionalPolicyRecord = Object.freeze({
      recordId,
      manifest,
      compiled: null,
      lifecycle: 'DRAFT',
      lifecycleUpdatedAt: at,
      approvalRefs: [...manifest.governanceApprovalReferences],
      supersededBy: null,
      contentHash: null,
    });
    this.records.set(recordId, record);
    return record;
  }

  get(recordId: string): InstitutionalPolicyRecord | undefined {
    return this.records.get(recordId);
  }

  listByInstitution(institutionId: string): readonly InstitutionalPolicyRecord[] {
    return [...this.records.values()].filter((r) => r.manifest.institutionId === institutionId);
  }

  getActive(institutionId: string, at: UtcInstant): InstitutionalPolicyRecord | null {
    const activeId = this.activeByInstitution.get(institutionId);
    if (!activeId) {
      return null;
    }
    const record = this.records.get(activeId);
    if (!record || record.lifecycle !== 'ACTIVE') {
      return null;
    }
    if (record.manifest.effectiveUntil && compareUtc(at, record.manifest.effectiveUntil) > 0) {
      return this.transition(record.recordId, 'EXPIRED', at);
    }
    return record;
  }

  transition(recordId: string, next: InstitutionalPolicyLifecycle, at: UtcInstant): InstitutionalPolicyRecord {
    const current = this.records.get(recordId);
    if (!current) {
      throw new Error(`unknown record ${recordId}`);
    }
    const allowed = TRANSITIONS[current.lifecycle];
    if (!allowed.includes(next)) {
      throw new Error(`invalid transition ${current.lifecycle} -> ${next}`);
    }
    const updated: InstitutionalPolicyRecord = Object.freeze({
      ...current,
      lifecycle: next,
      lifecycleUpdatedAt: at,
    });
    this.records.set(recordId, updated);
    if (next === 'ACTIVE') {
      this.activeByInstitution.set(current.manifest.institutionId, recordId);
    }
    if (next === 'SUPERSEDED' || next === 'REVOKED' || next === 'EXPIRED') {
      const activeId = this.activeByInstitution.get(current.manifest.institutionId);
      if (activeId === recordId) {
        this.activeByInstitution.delete(current.manifest.institutionId);
      }
    }
    return updated;
  }

  markValidated(recordId: string, at: UtcInstant): InstitutionalPolicyRecord {
    const record = this.get(recordId);
    if (!record) {
      throw new Error(`unknown record ${recordId}`);
    }
    const validation = validateInstitutionalPolicyManifest(record.manifest);
    if (!validation.ok) {
      throw new Error(validation.details.join('; '));
    }
    const compiled = compileInstitutionalPolicy(record.manifest, at);
    const withCompiled: InstitutionalPolicyRecord = Object.freeze({
      ...this.transition(recordId, 'VALIDATED', at),
      compiled,
      contentHash: compiled.contentHash,
    });
    this.records.set(recordId, withCompiled);
    return withCompiled;
  }

  approve(recordId: string, approvalReference: string, at: UtcInstant): InstitutionalPolicyRecord {
    const record = this.get(recordId);
    if (!record) {
      throw new Error(`unknown record ${recordId}`);
    }
    if (record.lifecycle !== 'PENDING_APPROVAL' && record.lifecycle !== 'APPROVED') {
      this.transition(recordId, 'PENDING_APPROVAL', at);
    }
    const refs = record.approvalRefs.includes(approvalReference)
      ? record.approvalRefs
      : [...record.approvalRefs, approvalReference];
    const approved = Object.freeze({
      ...this.transition(recordId, 'APPROVED', at),
      approvalRefs: refs,
    });
    this.records.set(recordId, approved);
    return approved;
  }

  activate(
    recordId: string,
    at: UtcInstant,
    options?: { readonly unauthorized?: boolean },
  ): InstitutionalPolicyRecord {
    const record = this.get(recordId);
    if (!record) {
      throw new Error(`unknown record ${recordId}`);
    }
    if (options?.unauthorized) {
      throw new Error('IMPC_UNAUTHORIZED_ACTIVATION');
    }
    if (!ACTIVATION_ALLOWED_FROM.includes(record.lifecycle)) {
      throw new Error('IMPC_UNAUTHORIZED_ACTIVATION');
    }
    if (!record.compiled) {
      throw new Error('policy must be validated before activation');
    }
    if (compareUtc(at, record.manifest.effectiveFrom) < 0) {
      this.transition(recordId, 'SCHEDULED', at);
      return this.get(recordId)!;
    }
    return this.transition(recordId, 'ACTIVE', at);
  }

  revoke(recordId: string, at: UtcInstant): InstitutionalPolicyRecord {
    return this.transition(recordId, 'REVOKED', at);
  }

  rollback(recordId: string, targetVersion: string, at: UtcInstant): InstitutionalPolicyRecord {
    const record = this.get(recordId);
    if (!record) {
      throw new Error(`unknown record ${recordId}`);
    }
    const siblings = this.listByInstitution(record.manifest.institutionId);
    const target = siblings.find(
      (r) => r.manifest.policyVersion === targetVersion && r.compiled !== null && r.lifecycle !== 'REVOKED',
    );
    if (!target?.compiled) {
      throw new Error(`no reconstructable version ${targetVersion}`);
    }
    const superseded = this.transition(recordId, 'SUPERSEDED', at);
    const reactivated = Object.freeze({
      ...target,
      lifecycle: 'ACTIVE' as const,
      lifecycleUpdatedAt: at,
      supersededBy: null,
    });
    this.records.set(target.recordId, reactivated);
    this.activeByInstitution.set(record.manifest.institutionId, target.recordId);
    return superseded;
  }

  snapshotCommitmentHash(record: InstitutionalPolicyRecord): string {
    return hashCanonical({
      institutionId: record.manifest.institutionId,
      policyId: record.manifest.policyId,
      policyVersion: record.manifest.policyVersion,
      contentHash: record.contentHash,
      lifecycle: record.lifecycle,
    });
  }

  getCompiled(recordId: string): CompiledInstitutionalPolicy | null {
    return this.records.get(recordId)?.compiled ?? null;
  }
}

export function createInstitutionalPolicyStore(): InstitutionalPolicyStore {
  return new InstitutionalPolicyStore();
}