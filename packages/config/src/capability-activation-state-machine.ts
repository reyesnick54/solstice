/**
 * Multi-person capability activation state machine (Wave 11 / P11.7).
 *
 * Replaces env-only activation with recorded evidence, distinct human approvals,
 * and a schedule time lock. Compile-time LIVE_* flags and SUNREY_LIVE_* env vars
 * remain necessary; they are not sufficient without ACTIVE state here.
 */

import { createHash } from 'node:crypto';

import { findLiveCapability, type LiveCapability, type LiveFundsClass } from './live-capabilities.ts';

export const CAPABILITY_ACTIVATION_SCHEMA = 'sunrey.capability_activation.v1' as const;

export const CAPABILITY_ACTIVATION_LIFECYCLE_STATES = [
  'LICENSE_REQUIRED',
  'EVIDENCE_ASSEMBLED',
  'UNDER_REVIEW',
  'APPROVED',
  'SCHEDULED',
  'ACTIVE',
  'SUSPENDED',
  'REVOKED',
] as const;
export type CapabilityActivationLifecycleState = (typeof CAPABILITY_ACTIVATION_LIFECYCLE_STATES)[number];

export const CAPABILITY_APPROVER_ROLES = ['COUNSEL', 'COMPLIANCE', 'SECURITY', 'EXECUTIVE'] as const;
export type CapabilityApproverRole = (typeof CAPABILITY_APPROVER_ROLES)[number];

export const CAPABILITY_ACTOR_KINDS = ['HUMAN', 'AI', 'SERVICE', 'AUTOMATION'] as const;
export type CapabilityActorKind = (typeof CAPABILITY_ACTOR_KINDS)[number];

export const CAPABILITY_ACTIVATION_TIME_LOCK_MS = 72 * 60 * 60 * 1000;

export type CapabilityEvidenceDigests = Readonly<{
  readonly licenseReferenceDigest: string;
  readonly counselPackDigest: string;
  readonly auditPackageDigest: string;
  readonly goReportDigest: string;
  readonly auditOpenCriticalHighCount: number;
}>;

export type CapabilityApprovalRecord = Readonly<{
  readonly approverId: string;
  readonly role: CapabilityApproverRole;
  readonly publicKeyHex: string;
  readonly signatureHex: string;
  readonly signedAtUtc: string;
}>;

export type CapabilityActivationRecord = Readonly<{
  readonly capabilityId: string;
  readonly state: CapabilityActivationLifecycleState;
  readonly evidenceDigests: CapabilityEvidenceDigests | null;
  readonly proposerId: string | null;
  readonly approvals: readonly CapabilityApprovalRecord[];
  readonly scheduledAtUtc: string | null;
  readonly vetoApproverId: string | null;
  readonly transitionCount: number;
}>;

export type ApproverDirectoryEntry = Readonly<{
  readonly approverId: string;
  readonly roles: readonly CapabilityApproverRole[];
  readonly publicKeyHex: string;
  readonly notBeforeUtc: string;
  readonly notAfterUtc: string | null;
  readonly revoked: boolean;
}>;

export type CapabilityTransitionActor = Readonly<{
  readonly actorId: string;
  readonly kind: CapabilityActorKind;
}>;

export type CapabilityActivationTransition = Readonly<{
  readonly schema: 'sunrey.capability.transition.v1';
  readonly capabilityId: string;
  readonly sequence: number;
  readonly fromState: CapabilityActivationLifecycleState;
  readonly toState: CapabilityActivationLifecycleState;
  readonly atUtc: string;
  readonly actor: CapabilityTransitionActor;
  readonly bodyDigest: string;
}>;

export type Ed25519VerifyFn = (
  publicKey: Uint8Array,
  message: Uint8Array,
  signature: Uint8Array,
) => boolean;

export type ProductionEvidenceBinding = Readonly<{
  readonly goReportDecision: 'GO' | 'NO_GO';
  readonly goReportDigest: string;
  readonly counselPackDigest: string;
  readonly auditPackageDigest: string;
  readonly auditOpenCriticalHighCount: number;
  readonly licenseReferenceDigest: string | null;
}>;

/** Committed production bindings — repository cannot satisfy EVIDENCE_ASSEMBLED. */
export const PRODUCTION_CAPABILITY_EVIDENCE_BINDING: ProductionEvidenceBinding = Object.freeze({
  goReportDecision: 'NO_GO',
  goReportDigest: '',
  counselPackDigest: '',
  auditPackageDigest: '',
  auditOpenCriticalHighCount: 0,
  licenseReferenceDigest: null,
});

/**
 * Registered human approver keys for production ceremonies.
 * New approvers require signatures from two existing directory members (checked in tests).
 */
export const PRODUCTION_APPROVER_DIRECTORY: readonly ApproverDirectoryEntry[] = Object.freeze([]);

export function capabilityTransitionAnchorPurpose(capabilityId: string, sequence: number): string {
  return `sunrey.capability.transition:${capabilityId}:${sequence}`;
}

function sha256HexCanonical(value: unknown): string {
  const json = canonicalJsonStringify(value);
  return createHash('sha256').update(json, 'utf8').digest('hex');
}

function canonicalJsonStringify(value: unknown): string {
  return JSON.stringify(sortJson(value));
}

function sortJson(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((entry) => sortJson(entry));
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    out[key] = sortJson(record[key]);
  }
  return out;
}

export function buildCapabilityApprovalMessage(input: {
  readonly capabilityId: string;
  readonly targetState: 'APPROVED';
  readonly evidenceDigests: CapabilityEvidenceDigests;
}): Uint8Array {
  const body = {
    schema: 'sunrey.capability.approval.v1',
    capabilityId: input.capabilityId,
    targetState: input.targetState,
    evidenceDigests: input.evidenceDigests,
  };
  return new TextEncoder().encode(canonicalJsonStringify(body));
}

export function requiredApprovalRoles(fundsClass: LiveFundsClass): readonly CapabilityApproverRole[] {
  if (fundsClass === 'CUSTOMER_FUNDS') {
    return CAPABILITY_APPROVER_ROLES;
  }
  return Object.freeze(['COUNSEL', 'COMPLIANCE', 'SECURITY'] as const);
}

export function isHexDigest(value: string): boolean {
  return value.length === 64 && /^[0-9a-f]+$/.test(value);
}

export function evidenceDigestsWellFormed(digests: CapabilityEvidenceDigests): boolean {
  return (
    isHexDigest(digests.licenseReferenceDigest) &&
    isHexDigest(digests.counselPackDigest) &&
    isHexDigest(digests.auditPackageDigest) &&
    isHexDigest(digests.goReportDigest) &&
    Number.isInteger(digests.auditOpenCriticalHighCount) &&
    digests.auditOpenCriticalHighCount >= 0
  );
}

export function productionEvidenceAcceptsDigests(digests: CapabilityEvidenceDigests): boolean {
  const binding = PRODUCTION_CAPABILITY_EVIDENCE_BINDING;
  if (binding.goReportDecision !== 'GO') return false;
  if (binding.auditOpenCriticalHighCount > 0) return false;
  if (digests.auditOpenCriticalHighCount > 0) return false;
  if (!binding.goReportDigest || digests.goReportDigest !== binding.goReportDigest) return false;
  if (!binding.counselPackDigest || digests.counselPackDigest !== binding.counselPackDigest) return false;
  if (!binding.auditPackageDigest || digests.auditPackageDigest !== binding.auditPackageDigest) return false;
  if (!binding.licenseReferenceDigest || digests.licenseReferenceDigest !== binding.licenseReferenceDigest) {
    return false;
  }
  return true;
}

export function resolveApproverAtUtc(
  directory: readonly ApproverDirectoryEntry[],
  approverId: string,
  atUtc: string,
): ApproverDirectoryEntry | null {
  const row = directory.find((entry) => entry.approverId === approverId);
  if (!row || row.revoked) return null;
  if (atUtc < row.notBeforeUtc) return null;
  if (row.notAfterUtc !== null && atUtc >= row.notAfterUtc) return null;
  return row;
}

export function verifyCapabilityApproval(input: {
  readonly capabilityId: string;
  readonly evidenceDigests: CapabilityEvidenceDigests;
  readonly approval: CapabilityApprovalRecord;
  readonly directory: readonly ApproverDirectoryEntry[];
  readonly verifyEd25519: Ed25519VerifyFn;
}): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  const message = buildCapabilityApprovalMessage({
    capabilityId: input.capabilityId,
    targetState: 'APPROVED',
    evidenceDigests: input.evidenceDigests,
  });
  const approver = resolveApproverAtUtc(input.directory, input.approval.approverId, input.approval.signedAtUtc);
  if (!approver) return { ok: false, reason: 'APPROVER_NOT_REGISTERED_OR_EXPIRED' };
  if (!approver.roles.includes(input.approval.role)) {
    return { ok: false, reason: 'APPROVER_ROLE_MISMATCH' };
  }
  if (approver.publicKeyHex !== input.approval.publicKeyHex) {
    return { ok: false, reason: 'APPROVER_KEY_MISMATCH' };
  }
  if (!isHexDigest(input.approval.publicKeyHex) || !/^[0-9a-f]+$/.test(input.approval.signatureHex)) {
    return { ok: false, reason: 'MALFORMED_SIGNATURE_MATERIAL' };
  }
  const publicKey = hexToBytes(input.approval.publicKeyHex);
  const signature = hexToBytes(input.approval.signatureHex);
  if (publicKey.length !== 32 || signature.length !== 64) {
    return { ok: false, reason: 'MALFORMED_SIGNATURE_LENGTH' };
  }
  const verified = input.verifyEd25519(publicKey, message, signature);
  if (!verified) return { ok: false, reason: 'SIGNATURE_INVALID' };
  return { ok: true };
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function approvalsSatisfied(input: {
  readonly capability: LiveCapability;
  readonly evidenceDigests: CapabilityEvidenceDigests;
  readonly approvals: readonly CapabilityApprovalRecord[];
  readonly proposerId: string | null;
  readonly directory: readonly ApproverDirectoryEntry[];
  readonly verifyEd25519: Ed25519VerifyFn;
}): { readonly ok: boolean; readonly missingRoles: readonly CapabilityApproverRole[] } {
  const required = requiredApprovalRoles(input.capability.fundsClass);
  const acceptedRoles = new Set<CapabilityApproverRole>();
  const approverIds = new Set<string>();
  for (const approval of input.approvals) {
    const result = verifyCapabilityApproval({
      capabilityId: input.capability.id,
      evidenceDigests: input.evidenceDigests,
      approval,
      directory: input.directory,
      verifyEd25519: input.verifyEd25519,
    });
    if (!result.ok) continue;
    if (input.proposerId !== null && approval.approverId === input.proposerId) continue;
    if (approverIds.has(approval.approverId)) continue;
    approverIds.add(approval.approverId);
    acceptedRoles.add(approval.role);
  }
  const missingRoles = required.filter((role) => !acceptedRoles.has(role));
  return Object.freeze({ ok: missingRoles.length === 0, missingRoles: Object.freeze(missingRoles) });
}

export type CapabilityActivationStore = {
  get(capabilityId: string): CapabilityActivationRecord | null;
  set(record: CapabilityActivationRecord): void;
};

export function createCapabilityActivationStore(
  initial?: Readonly<Record<string, CapabilityActivationRecord>>,
): CapabilityActivationStore {
  const map = new Map<string, CapabilityActivationRecord>(Object.entries(initial ?? {}));
  return {
    get: (id) => map.get(id) ?? null,
    set: (record) => {
      map.set(record.capabilityId, record);
    },
  };
}

export const productionCapabilityActivationStore = createCapabilityActivationStore();

/** Fixture helper: in-memory store with capabilities already in ACTIVE (tests and rehearsals only). */
export function createActivationStoreWithActiveCapabilities(
  capabilityIds: readonly string[],
): CapabilityActivationStore {
  const initial: Record<string, CapabilityActivationRecord> = {};
  for (const capabilityId of capabilityIds) {
    initial[capabilityId] = Object.freeze({
      capabilityId,
      state: 'ACTIVE',
      evidenceDigests: null,
      proposerId: null,
      approvals: Object.freeze([]),
      scheduledAtUtc: null,
      vetoApproverId: null,
      transitionCount: 0,
    });
  }
  return createCapabilityActivationStore(initial);
}

export function initialCapabilityActivationRecord(capabilityId: string): CapabilityActivationRecord {
  return Object.freeze({
    capabilityId,
    state: 'LICENSE_REQUIRED',
    evidenceDigests: null,
    proposerId: null,
    approvals: Object.freeze([]),
    scheduledAtUtc: null,
    vetoApproverId: null,
    transitionCount: 0,
  });
}

export function getCapabilityActivationRecord(
  capabilityId: string,
  store: CapabilityActivationStore = productionCapabilityActivationStore,
): CapabilityActivationRecord {
  return store.get(capabilityId) ?? initialCapabilityActivationRecord(capabilityId);
}

export function isCapabilityActivationStateActive(
  capabilityId: string,
  store: CapabilityActivationStore = productionCapabilityActivationStore,
): boolean {
  return getCapabilityActivationRecord(capabilityId, store).state === 'ACTIVE';
}

/** Capability ids listed in SUNREY_LIVE_CAPABILITIES for env-scoped tests. */
export function capabilityIdsFromLiveEnv(
  env: Readonly<Record<string, string | undefined>>,
): readonly string[] {
  return (env.SUNREY_LIVE_CAPABILITIES ?? '')
    .split(',')
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);
}

function activeCapabilityActivationRecordForTests(capabilityId: string): CapabilityActivationRecord {
  return Object.freeze({
    capabilityId,
    state: 'ACTIVE',
    evidenceDigests: null,
    proposerId: null,
    approvals: Object.freeze([]),
    scheduledAtUtc: null,
    vetoApproverId: null,
    transitionCount: 0,
  });
}

/**
 * Test harness: mark capabilities ACTIVE in the production activation store (simulates
 * a completed P11.7 ceremony). Call restore() when the test finishes.
 */
export function installTestCapabilityActivationActives(
  capabilityIds: readonly string[],
): { readonly restore: () => void } {
  const snapshots = capabilityIds.map((capabilityId) => ({
    capabilityId,
    prior: productionCapabilityActivationStore.get(capabilityId),
  }));
  for (const capabilityId of capabilityIds) {
    productionCapabilityActivationStore.set(activeCapabilityActivationRecordForTests(capabilityId));
  }
  return {
    restore: () => {
      for (const { capabilityId, prior } of snapshots) {
        productionCapabilityActivationStore.set(
          prior ?? initialCapabilityActivationRecord(capabilityId),
        );
      }
    },
  };
}

/** Seeds ACTIVE records for every capability id in env.SUNREY_LIVE_CAPABILITIES. */
export function installTestCapabilityActivationForEnv(
  env: Readonly<Record<string, string | undefined>>,
): { readonly restore: () => void } {
  return installTestCapabilityActivationActives(capabilityIdsFromLiveEnv(env));
}

export type CapabilityTransitionResult =
  | {
      readonly ok: true;
      readonly record: CapabilityActivationRecord;
      readonly transition: CapabilityActivationTransition;
    }
  | { readonly ok: false; readonly reason: string };

function buildTransition(input: {
  readonly record: CapabilityActivationRecord;
  readonly toState: CapabilityActivationLifecycleState;
  readonly atUtc: string;
  readonly actor: CapabilityTransitionActor;
}): CapabilityActivationTransition {
  const sequence = input.record.transitionCount + 1;
  const body = {
    schema: 'sunrey.capability.transition.v1' as const,
    capabilityId: input.record.capabilityId,
    sequence,
    fromState: input.record.state,
    toState: input.toState,
    atUtc: input.atUtc,
    actor: input.actor,
  };
  return Object.freeze({
    ...body,
    bodyDigest: sha256HexCanonical(body),
  });
}

function rejectActorKind(actor: CapabilityTransitionActor): string | null {
  if (actor.kind !== 'HUMAN') {
    return actor.kind === 'AI' ? 'AI_CANNOT_TRANSITION' : 'AUTOMATION_CANNOT_TRANSITION';
  }
  return null;
}

export function transitionCapabilityActivation(input: {
  readonly record: CapabilityActivationRecord;
  readonly action:
    | { readonly type: 'ASSEMBLE_EVIDENCE'; readonly evidenceDigests: CapabilityEvidenceDigests }
    | {
        readonly type: 'SUBMIT_FOR_REVIEW';
        readonly proposerId: string;
        readonly atUtc: string;
        readonly actor: CapabilityTransitionActor;
      }
    | {
        readonly type: 'RECORD_APPROVAL';
        readonly approval: CapabilityApprovalRecord;
        readonly directory: readonly ApproverDirectoryEntry[];
        readonly verifyEd25519: Ed25519VerifyFn;
      }
    | { readonly type: 'SCHEDULE'; readonly atUtc: string; readonly actor: CapabilityTransitionActor }
    | { readonly type: 'ACTIVATE'; readonly atUtc: string; readonly actor: CapabilityTransitionActor }
    | { readonly type: 'VETO'; readonly approverId: string; readonly atUtc: string; readonly actor: CapabilityTransitionActor }
    | { readonly type: 'SUSPEND'; readonly atUtc: string; readonly actor: CapabilityTransitionActor }
    | { readonly type: 'REVOKE'; readonly atUtc: string; readonly actor: CapabilityTransitionActor }
    | { readonly type: 'REACTIVATE_REQUEST'; readonly atUtc: string; readonly actor: CapabilityTransitionActor };
  readonly capability?: LiveCapability | null;
  readonly evidenceBinding?: ProductionEvidenceBinding;
}): CapabilityTransitionResult {
  const capability = input.capability ?? findLiveCapability(input.record.capabilityId);
  if (!capability) return { ok: false, reason: 'UNKNOWN_CAPABILITY' };

  const record = input.record;
  const binding = input.evidenceBinding ?? PRODUCTION_CAPABILITY_EVIDENCE_BINDING;

  const apply = (
    toState: CapabilityActivationLifecycleState,
    actor: CapabilityTransitionActor,
    atUtc: string,
    patch: Partial<CapabilityActivationRecord>,
  ): CapabilityTransitionResult => {
    const transition = buildTransition({ record, toState, atUtc, actor });
    const next = Object.freeze({
      ...record,
      ...patch,
      state: toState,
      transitionCount: record.transitionCount + 1,
    });
    return Object.freeze({ ok: true, record: next, transition });
  };

  switch (input.action.type) {
    case 'ASSEMBLE_EVIDENCE': {
      if (record.state !== 'LICENSE_REQUIRED' && record.state !== 'SUSPENDED') {
        return { ok: false, reason: 'INVALID_STATE_FOR_EVIDENCE' };
      }
      const digests = input.action.evidenceDigests;
      if (!evidenceDigestsWellFormed(digests)) return { ok: false, reason: 'EVIDENCE_MALFORMED' };
      if (digests.auditOpenCriticalHighCount > 0) return { ok: false, reason: 'AUDIT_FINDINGS_OPEN' };
      const productionOk =
        binding.goReportDecision === 'GO' &&
        digests.goReportDigest === binding.goReportDigest &&
        digests.counselPackDigest === binding.counselPackDigest &&
        digests.auditPackageDigest === binding.auditPackageDigest &&
        digests.auditOpenCriticalHighCount === binding.auditOpenCriticalHighCount &&
        binding.licenseReferenceDigest !== null &&
        digests.licenseReferenceDigest === binding.licenseReferenceDigest;
      if (!productionOk) return { ok: false, reason: 'PRODUCTION_EVIDENCE_UNAVAILABLE' };
      return apply(
        'EVIDENCE_ASSEMBLED',
        { actorId: 'evidence-assembler', kind: 'HUMAN' },
        '1970-01-01T00:00:00.000Z',
        { evidenceDigests: digests },
      );
    }
    case 'SUBMIT_FOR_REVIEW': {
      const actorBlock = rejectActorKind(input.action.actor);
      if (actorBlock) return { ok: false, reason: actorBlock };
      if (record.state !== 'EVIDENCE_ASSEMBLED') return { ok: false, reason: 'INVALID_STATE_FOR_REVIEW' };
      return apply('UNDER_REVIEW', input.action.actor, input.action.atUtc, {
        proposerId: input.action.proposerId,
      });
    }
    case 'RECORD_APPROVAL': {
      if (record.state !== 'UNDER_REVIEW' && record.state !== 'APPROVED') {
        return { ok: false, reason: 'INVALID_STATE_FOR_APPROVAL' };
      }
      if (!record.evidenceDigests) return { ok: false, reason: 'EVIDENCE_MISSING' };
      const verification = verifyCapabilityApproval({
        capabilityId: record.capabilityId,
        evidenceDigests: record.evidenceDigests,
        approval: input.action.approval,
        directory: input.action.directory,
        verifyEd25519: input.action.verifyEd25519,
      });
      if (!verification.ok) return { ok: false, reason: verification.reason };
      const approvals = Object.freeze([...record.approvals, input.action.approval]);
      const satisfied = approvalsSatisfied({
        capability,
        evidenceDigests: record.evidenceDigests,
        approvals,
        proposerId: record.proposerId,
        directory: input.action.directory,
        verifyEd25519: input.action.verifyEd25519,
      });
      if (!satisfied.ok) {
        return apply(
          'UNDER_REVIEW',
          { actorId: input.action.approval.approverId, kind: 'HUMAN' },
          input.action.approval.signedAtUtc,
          { approvals },
        );
      }
      return apply(
        'APPROVED',
        { actorId: input.action.approval.approverId, kind: 'HUMAN' },
        input.action.approval.signedAtUtc,
        { approvals },
      );
    }
    case 'SCHEDULE': {
      const actorBlock = rejectActorKind(input.action.actor);
      if (actorBlock) return { ok: false, reason: actorBlock };
      if (record.state !== 'APPROVED') return { ok: false, reason: 'INVALID_STATE_FOR_SCHEDULE' };
      return apply('SCHEDULED', input.action.actor, input.action.atUtc, {
        scheduledAtUtc: input.action.atUtc,
        vetoApproverId: null,
      });
    }
    case 'VETO': {
      const actorBlock = rejectActorKind(input.action.actor);
      if (actorBlock) return { ok: false, reason: actorBlock };
      if (record.state !== 'SCHEDULED') return { ok: false, reason: 'INVALID_STATE_FOR_VETO' };
      return apply('UNDER_REVIEW', input.action.actor, input.action.atUtc, {
        scheduledAtUtc: null,
        vetoApproverId: input.action.approverId,
        approvals: Object.freeze([]),
      });
    }
    case 'ACTIVATE': {
      const actorBlock = rejectActorKind(input.action.actor);
      if (actorBlock) return { ok: false, reason: actorBlock };
      if (record.state !== 'SCHEDULED' || !record.scheduledAtUtc) {
        return { ok: false, reason: 'INVALID_STATE_FOR_ACTIVATE' };
      }
      const scheduledMs = Date.parse(record.scheduledAtUtc);
      const nowMs = Date.parse(input.action.atUtc);
      if (!Number.isFinite(scheduledMs) || !Number.isFinite(nowMs)) {
        return { ok: false, reason: 'INVALID_TIMESTAMP' };
      }
      if (nowMs - scheduledMs < CAPABILITY_ACTIVATION_TIME_LOCK_MS) {
        return { ok: false, reason: 'TIME_LOCK_NOT_ELAPSED' };
      }
      return apply('ACTIVE', input.action.actor, input.action.atUtc, {});
    }
    case 'SUSPEND': {
      const actorBlock = rejectActorKind(input.action.actor);
      if (actorBlock) return { ok: false, reason: actorBlock };
      if (record.state === 'REVOKED') return { ok: false, reason: 'ALREADY_REVOKED' };
      return apply('SUSPENDED', input.action.actor, input.action.atUtc, {});
    }
    case 'REVOKE': {
      const actorBlock = rejectActorKind(input.action.actor);
      if (actorBlock) return { ok: false, reason: actorBlock };
      return apply('REVOKED', input.action.actor, input.action.atUtc, {});
    }
    case 'REACTIVATE_REQUEST': {
      const actorBlock = rejectActorKind(input.action.actor);
      if (actorBlock) return { ok: false, reason: actorBlock };
      if (record.state !== 'SUSPENDED') return { ok: false, reason: 'INVALID_STATE_FOR_REACTIVATION' };
      return apply('UNDER_REVIEW', input.action.actor, input.action.atUtc, {
        approvals: Object.freeze([]),
      });
    }
    default:
      return { ok: false, reason: 'UNKNOWN_ACTION' };
  }
}