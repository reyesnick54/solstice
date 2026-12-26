/**
 * Wave 11 (P11.7) — SkyRey live-capability activation state machine (rehearsal only).
 *
 * Records multi-party human approvals and prerequisite digests for each SkyRey
 * live capability. This module never flips ENVIRONMENT, LIVE_* flags, or
 * SUNREY_LIVE_CAPABILITIES; it never calls assertLiveCapabilityActive to enable
 * production connectivity.
 */

import { findLiveCapability } from '@solstice/config';

import { SKYREY_LIVE_CAPABILITY_IDS } from '../policy/facts.ts';

export const SKYREY_ACTIVATION_MACHINE_SCHEMA_ID = 'cip.skyrey.activation_state_machine.v1' as const;

/** Hard guard: Wave 11 code must not perform live activation. */
export const SKYREY_ACTIVATION_LIVE_CONNECTIVITY_FORBIDDEN = true as const;

export const SKYREY_ACTIVATION_STATES = [
  'OFF',
  'PREREQUISITES_RECORDED',
  'AWAITING_HUMAN_APPROVALS',
  'APPROVALS_SATISFIED',
  'ACTIVATION_CANDIDATE',
] as const;
export type SkyreyActivationState = (typeof SKYREY_ACTIVATION_STATES)[number];

/** Canonical capability ids (sorted, deduped) drawn from the civic policy facts table. */
export const SKYREY_ACTIVATION_CAPABILITY_IDS = Object.freeze(
  [...new Set(Object.values(SKYREY_LIVE_CAPABILITY_IDS))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
);

export const REQUIRED_SKYREY_ACTIVATION_APPROVAL_ROLES = Object.freeze([
  'PROTOCOL_AUTHORITY',
  'SECURITY_AUTHORITY',
  'OPERATIONS_AUTHORITY',
  'ASSURANCE_AUTHORITY',
  'REGULATORY_EVIDENCE_AUTHORITY',
] as const);
export type SkyreyActivationApprovalRole = (typeof REQUIRED_SKYREY_ACTIVATION_APPROVAL_ROLES)[number];

export const REJECTED_SKYREY_ACTIVATION_ACTOR_KINDS = Object.freeze(['AI', 'AGENT', 'AUTOMATION'] as const);
export type RejectedSkyreyActivationActorKind = (typeof REJECTED_SKYREY_ACTIVATION_ACTOR_KINDS)[number];

export type SkyreyActivationActorKind = 'HUMAN' | RejectedSkyreyActivationActorKind;

export type SkyreyActivationPrerequisites = Readonly<{
  readonly capabilityId: string;
  readonly counselPackManifestDigest: string;
  readonly threatRegisterDigest: string;
  readonly goNoGoReportDigest: string;
  /** Licence reference string that would satisfy LICENSE_REQUIRED (not written to the registry here). */
  readonly licenseReference: string | null;
  readonly adrRefs: readonly string[];
}>;

export type SkyreyActivationApprovalRecord = Readonly<{
  readonly capabilityId: string;
  readonly role: SkyreyActivationApprovalRole;
  readonly actorId: string;
  readonly actorKind: SkyreyActivationActorKind;
  readonly prerequisiteBundleDigest: string;
  readonly recordedAtUtc: string;
  readonly accepted: boolean;
  readonly rejectionReason: string | null;
}>;

export type SkyreyActivationCapabilitySnapshot = Readonly<{
  readonly capabilityId: string;
  readonly owner: string;
  readonly adr: string;
  readonly fundsClass: string;
  readonly status: string;
  readonly state: SkyreyActivationState;
  readonly prerequisiteBundleDigest: string | null;
  readonly missingApprovalRoles: readonly SkyreyActivationApprovalRole[];
  readonly approvalCount: number;
  readonly licenseReferenceRecorded: boolean;
  readonly goNoGoPassing: boolean;
}>;

export type SkyreyActivationMachineSnapshot = Readonly<{
  readonly schemaId: typeof SKYREY_ACTIVATION_MACHINE_SCHEMA_ID;
  readonly capabilities: readonly SkyreyActivationCapabilitySnapshot[];
  readonly machineDigest: string;
}>;

export function skyreyActivationCapabilityRegistryRow(capabilityId: string): {
  readonly owner: string;
  readonly adr: string;
  readonly fundsClass: string;
  readonly status: string;
} | null {
  const row = findLiveCapability(capabilityId);
  if (!row) return null;
  return Object.freeze({
    owner: row.owner,
    adr: row.adr,
    fundsClass: row.fundsClass,
    status: row.status,
  });
}