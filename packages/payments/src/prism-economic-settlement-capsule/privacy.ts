import { commitCanonical } from '../../../sunrey-chain/src/hash.ts';

import {
  ESC_DISCLOSURE_DOMAIN,
  ESC_DISCLOSURE_FIELDS,
  ESC_FORBIDDEN_DISCLOSURE_KEYS,
  type EscDisclosureProfile,
} from './constants.ts';
import type { EconomicSettlementCapsule, EscDisclosedCapsule } from './types.ts';

const FORBIDDEN = new Set<string>(ESC_FORBIDDEN_DISCLOSURE_KEYS);

export function assertEscDisclosurePrivacySafe(value: unknown): void {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    for (const key of Object.keys(value as Record<string, unknown>)) {
      if (FORBIDDEN.has(key)) {
        throw new Error(`ESC disclosure contains forbidden field: ${key}`);
      }
    }
  }
}

export function discloseEscCapsule(input: {
  readonly profile: EscDisclosureProfile;
  readonly capsule: EconomicSettlementCapsule;
  readonly disclosedAt: string;
}): EscDisclosedCapsule {
  const allowed = new Set(ESC_DISCLOSURE_FIELDS[input.profile]);
  const source: Record<string, string | null> = {
    capsuleId: input.capsule.capsuleId,
    protocolVersion: input.capsule.protocolVersion,
    lifecycleStatus: input.capsule.lifecycleStatus,
    capsuleCommitmentId: input.capsule.capsuleCommitmentId,
    economicIntentCommitment: input.capsule.economicIntentCommitment,
    authorizedPrincipalRef: input.capsule.authorizedPrincipalRef,
    sourceAccountRef: input.capsule.sourceAccountRef,
    destinationAccountRef: input.capsule.destinationAccountRef,
    sourceAssetId: input.capsule.sourceAsset.assetId,
    destinationAssetId: input.capsule.destinationAsset.assetId,
    sourceAmountMinor: input.capsule.sourceAmountMinor,
    minimumDestinationAmountMinor: input.capsule.minimumDestinationAmountMinor,
    maximumAuthorizedFeesMinor: input.capsule.maximumAuthorizedFeesMinor,
    maximumAcceptableSlippageBps: input.capsule.maximumAcceptableSlippageBps,
    settlementRouteRef: input.capsule.settlementRouteRef,
    executableQuoteRef: input.capsule.executableQuoteRef,
    quoteExpiresAt: input.capsule.quoteExpiresAt,
    complianceEvidenceCommitment: input.capsule.complianceEvidenceCommitment,
    institutionalPolicyCommitment: input.capsule.institutionalPolicyCommitment,
    executionAuthorizationRef: input.capsule.executionAuthorizationRef,
    capsuleExpiresAt: input.capsule.capsuleExpiresAt,
    createdAt: input.capsule.createdAt,
  };
  const disclosed: Record<string, string | null> = {};
  for (const field of allowed) {
    disclosed[field] = source[field] ?? null;
  }
  assertEscDisclosurePrivacySafe(disclosed);
  const disclosureDigest = commitCanonical({
    domain: ESC_DISCLOSURE_DOMAIN,
    profile: input.profile,
    capsuleId: input.capsule.capsuleId,
    disclosed,
  });
  return Object.freeze({
    profile: input.profile,
    capsuleId: input.capsule.capsuleId,
    disclosedFields: Object.freeze(disclosed),
    disclosedAt: input.disclosedAt,
    disclosureDigest,
  });
}

export function verifyDisclosedEscCapsule(bundle: EscDisclosedCapsule, capsule: EconomicSettlementCapsule): boolean {
  const expected = discloseEscCapsule({
    profile: bundle.profile,
    capsule,
    disclosedAt: bundle.disclosedAt,
  });
  return expected.disclosureDigest === bundle.disclosureDigest;
}