/**
 * Credential withdrawal without deanonymising handles (P7.7).
 * No revocation id is stored — only lapse, renewal refusal, and issuer emergency removal.
 */
import type { VerifierIssuerRegistry } from '../../verification/identity.ts';

/** Epoch id string comparison matches civic epoch ordering (lexicographic on canonical ids). */
function epochAtOrAfter(epochId: string, boundaryEpochId: string): boolean {
  return epochId >= boundaryEpochId;
}

/** True when the issuer may accept registrations for this epoch. */
export function issuerAcceptsEpoch(
  issuerId: string,
  epochId: string,
  emergencyRevokedFromEpochId: string | null,
  registry: VerifierIssuerRegistry,
): boolean {
  if (!registry.get(issuerId)) {
    return false;
  }
  if (emergencyRevokedFromEpochId === null) {
    return true;
  }
  return !epochAtOrAfter(epochId, emergencyRevokedFromEpochId);
}

export type IssuerEmergencyRevocationEvent = Readonly<{
  readonly issuerId: string;
  readonly effectiveFromEpochId: string;
  readonly approvers: readonly string[];
  readonly eventDigest: string;
}>;

export function recordIssuerEmergencyRevocation(input: {
  readonly issuerId: string;
  readonly effectiveFromEpochId: string;
  readonly approvers: readonly string[];
}): IssuerEmergencyRevocationEvent {
  const approvers = [...new Set(input.approvers.filter((a) => a.length > 0))].sort();
  if (approvers.length < 2) {
    throw new Error('issuer emergency revocation requires two approvers');
  }
  return Object.freeze({
    issuerId: input.issuerId,
    effectiveFromEpochId: input.effectiveFromEpochId,
    approvers: Object.freeze(approvers),
    eventDigest: `emergency:${input.issuerId}:${input.effectiveFromEpochId}`,
  });
}