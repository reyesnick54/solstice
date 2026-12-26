import { createHash } from 'node:crypto';

import { commitCanonical } from '@solstice/sunrey-chain';
import { findLiveCapability, liveCapabilityBlocker } from '@solstice/config';

import {
  REQUIRED_SKYREY_ACTIVATION_APPROVAL_ROLES,
  REJECTED_SKYREY_ACTIVATION_ACTOR_KINDS,
  SKYREY_ACTIVATION_CAPABILITY_IDS,
  SKYREY_ACTIVATION_LIVE_CONNECTIVITY_FORBIDDEN,
  SKYREY_ACTIVATION_MACHINE_SCHEMA_ID,
  type SkyreyActivationApprovalRecord,
  type SkyreyActivationApprovalRole,
  type SkyreyActivationCapabilitySnapshot,
  type SkyreyActivationMachineSnapshot,
  type SkyreyActivationPrerequisites,
  type SkyreyActivationState,
} from './activation-types.ts';

export {
  REQUIRED_SKYREY_ACTIVATION_APPROVAL_ROLES,
  REJECTED_SKYREY_ACTIVATION_ACTOR_KINDS,
  SKYREY_ACTIVATION_CAPABILITY_IDS,
  SKYREY_ACTIVATION_LIVE_CONNECTIVITY_FORBIDDEN,
  SKYREY_ACTIVATION_MACHINE_SCHEMA_ID,
  SKYREY_ACTIVATION_STATES,
  skyreyActivationCapabilityRegistryRow,
} from './activation-types.ts';
export type {
  SkyreyActivationActorKind,
  SkyreyActivationApprovalRecord,
  SkyreyActivationApprovalRole,
  SkyreyActivationCapabilitySnapshot,
  SkyreyActivationMachineSnapshot,
  SkyreyActivationPrerequisites,
  SkyreyActivationState,
} from './activation-types.ts';

function sha256HexUtf8(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export function skyreyActivationPrerequisiteBundleDigest(
  prerequisites: SkyreyActivationPrerequisites,
): string {
  const body = {
    capabilityId: prerequisites.capabilityId,
    counselPackManifestDigest: prerequisites.counselPackManifestDigest,
    threatRegisterDigest: prerequisites.threatRegisterDigest,
    goNoGoReportDigest: prerequisites.goNoGoReportDigest,
    licenseReference: prerequisites.licenseReference,
    adrRefs: [...prerequisites.adrRefs].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
  };
  return sha256HexUtf8(commitCanonical(body));
}

function prerequisitesWellFormed(prerequisites: SkyreyActivationPrerequisites): boolean {
  if (!(SKYREY_ACTIVATION_CAPABILITY_IDS as readonly string[]).includes(prerequisites.capabilityId)) {
    return false;
  }
  if (!findLiveCapability(prerequisites.capabilityId)) return false;
  const digestFields = [
    prerequisites.counselPackManifestDigest,
    prerequisites.threatRegisterDigest,
    prerequisites.goNoGoReportDigest,
  ];
  if (digestFields.some((d) => d.length !== 64 || !/^[0-9a-f]+$/.test(d))) return false;
  if (prerequisites.adrRefs.length === 0) return false;
  return true;
}

function licenseSatisfied(prerequisites: SkyreyActivationPrerequisites): boolean {
  const cap = findLiveCapability(prerequisites.capabilityId);
  if (!cap) return false;
  const blocker = liveCapabilityBlocker(cap);
  if (blocker !== 'LICENSE_REQUIRED') return true;
  const ref = prerequisites.licenseReference?.trim() ?? '';
  return ref.length > 0;
}

export function recordSkyreyActivationApproval(input: {
  readonly prerequisites: SkyreyActivationPrerequisites;
  readonly role: SkyreyActivationApprovalRole;
  readonly actorId: string;
  readonly actorKind: SkyreyActivationApprovalRecord['actorKind'];
  readonly recordedAtUtc: string;
}): SkyreyActivationApprovalRecord {
  const bundleDigest = skyreyActivationPrerequisiteBundleDigest(input.prerequisites);
  const rejectedKind = (REJECTED_SKYREY_ACTIVATION_ACTOR_KINDS as readonly string[]).includes(
    input.actorKind,
  );
  if (input.actorKind !== 'HUMAN' || rejectedKind) {
    const reason =
      input.actorKind === 'AGENT'
        ? 'AGENT_CANNOT_APPROVE'
        : input.actorKind === 'AUTOMATION'
          ? 'AUTOMATION_CANNOT_APPROVE'
          : 'AI_CANNOT_APPROVE';
    return Object.freeze({
      capabilityId: input.prerequisites.capabilityId,
      role: input.role,
      actorId: input.actorId,
      actorKind: input.actorKind,
      prerequisiteBundleDigest: bundleDigest,
      recordedAtUtc: input.recordedAtUtc,
      accepted: false,
      rejectionReason: reason,
    });
  }
  if (!prerequisitesWellFormed(input.prerequisites)) {
    return Object.freeze({
      capabilityId: input.prerequisites.capabilityId,
      role: input.role,
      actorId: input.actorId,
      actorKind: 'HUMAN',
      prerequisiteBundleDigest: bundleDigest,
      recordedAtUtc: input.recordedAtUtc,
      accepted: false,
      rejectionReason: 'PREREQUISITES_INVALID',
    });
  }
  return Object.freeze({
    capabilityId: input.prerequisites.capabilityId,
    role: input.role,
    actorId: input.actorId,
    actorKind: 'HUMAN',
    prerequisiteBundleDigest: bundleDigest,
    recordedAtUtc: input.recordedAtUtc,
    accepted: true,
    rejectionReason: null,
  });
}

function approvalsSatisfied(
  prerequisites: SkyreyActivationPrerequisites | null,
  approvals: readonly SkyreyActivationApprovalRecord[],
): { readonly satisfied: boolean; readonly missingRoles: readonly SkyreyActivationApprovalRole[] } {
  if (!prerequisites) {
    return { satisfied: false, missingRoles: REQUIRED_SKYREY_ACTIVATION_APPROVAL_ROLES };
  }
  const bundleDigest = skyreyActivationPrerequisiteBundleDigest(prerequisites);
  const accepted = approvals.filter(
    (row) =>
      row.capabilityId === prerequisites.capabilityId &&
      row.accepted &&
      row.prerequisiteBundleDigest === bundleDigest,
  );
  const actors = new Set(accepted.map((row) => row.actorId));
  const rolesPresent = new Set(accepted.map((row) => row.role));
  const distinctActors = actors.size === accepted.length;
  const missingRoles = REQUIRED_SKYREY_ACTIVATION_APPROVAL_ROLES.filter((role) => !rolesPresent.has(role));
  const satisfied =
    distinctActors &&
    missingRoles.length === 0 &&
    accepted.length === REQUIRED_SKYREY_ACTIVATION_APPROVAL_ROLES.length;
  return { satisfied, missingRoles };
}

export function deriveSkyreyActivationState(input: {
  readonly prerequisites: SkyreyActivationPrerequisites | null;
  readonly approvals: readonly SkyreyActivationApprovalRecord[];
  readonly goNoGoPassing: boolean;
}): SkyreyActivationState {
  const prereq = input.prerequisites;
  if (!prereq || !prerequisitesWellFormed(prereq)) return 'OFF';
  const bundleDigest = skyreyActivationPrerequisiteBundleDigest(prereq);
  const { satisfied, missingRoles } = approvalsSatisfied(prereq, input.approvals);
  if (!satisfied && missingRoles.length === REQUIRED_SKYREY_ACTIVATION_APPROVAL_ROLES.length) {
    return 'PREREQUISITES_RECORDED';
  }
  if (!satisfied) return 'AWAITING_HUMAN_APPROVALS';
  if (!input.goNoGoPassing || !licenseSatisfied(prereq)) return 'APPROVALS_SATISFIED';
  return 'ACTIVATION_CANDIDATE';
}

export function buildSkyreyActivationMachineSnapshot(input: {
  readonly prerequisitesByCapability: Readonly<Record<string, SkyreyActivationPrerequisites>>;
  readonly approvals: readonly SkyreyActivationApprovalRecord[];
  readonly goNoGoPassingByCapability: Readonly<Record<string, boolean>>;
}): SkyreyActivationMachineSnapshot {
  const capabilities: SkyreyActivationCapabilitySnapshot[] = [];
  for (const capabilityId of SKYREY_ACTIVATION_CAPABILITY_IDS) {
    const registry = findLiveCapability(capabilityId);
    const prerequisites = input.prerequisitesByCapability[capabilityId] ?? null;
    const bundleDigest = prerequisites ? skyreyActivationPrerequisiteBundleDigest(prerequisites) : null;
    const capApprovals = input.approvals.filter((row) => row.capabilityId === capabilityId);
    const { missingRoles } = approvalsSatisfied(prerequisites, capApprovals);
    const goNoGoPassing = input.goNoGoPassingByCapability[capabilityId] ?? false;
    const state = deriveSkyreyActivationState({
      prerequisites,
      approvals: capApprovals,
      goNoGoPassing,
    });
    capabilities.push(
      Object.freeze({
        capabilityId,
        owner: registry?.owner ?? 'UNKNOWN',
        adr: registry?.adr ?? 'UNKNOWN',
        fundsClass: registry?.fundsClass ?? 'UNKNOWN',
        status: registry?.status ?? 'UNKNOWN',
        state,
        prerequisiteBundleDigest: bundleDigest,
        missingApprovalRoles: Object.freeze([...missingRoles]),
        approvalCount: capApprovals.filter((row) => row.accepted).length,
        licenseReferenceRecorded: prerequisites ? licenseSatisfied(prerequisites) : false,
        goNoGoPassing,
      }),
    );
  }
  const body = {
    schemaId: SKYREY_ACTIVATION_MACHINE_SCHEMA_ID,
    capabilities: capabilities.map((row) => ({
      capabilityId: row.capabilityId,
      state: row.state,
      prerequisiteBundleDigest: row.prerequisiteBundleDigest,
      approvalCount: row.approvalCount,
      licenseReferenceRecorded: row.licenseReferenceRecorded,
      goNoGoPassing: row.goNoGoPassing,
    })),
  };
  const machineDigest = sha256HexUtf8(commitCanonical(body));
  return Object.freeze({
    schemaId: SKYREY_ACTIVATION_MACHINE_SCHEMA_ID,
    capabilities: Object.freeze(capabilities),
    machineDigest,
  });
}

/**
 * Wave 11 guard: callers that might arm live connectivity must assert this first.
 * Throws if the compile-time forbidden flag is ever flipped in source.
 */
export function assertSkyreyActivationNeverFlipsLiveFlags(): void {
  if (SKYREY_ACTIVATION_LIVE_CONNECTIVITY_FORBIDDEN !== true) {
    throw new Error('skyrey activation machine lost LIVE_CONNECTIVITY_FORBIDDEN guard');
  }
}