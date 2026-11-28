/**
 * SFF3-017 — ATLAS Bank-Issued Programmable Deposit Gateway constants.
 * Simulation only. SunRey is not a licensed deposit-taking institution.
 */

export const PROGRAMMABLE_DEPOSIT_CAPABILITY_ID = 'sunrey-atlas-programmable-deposit-gateway' as const;
export const PROGRAMMABLE_DEPOSIT_SCHEMA_VERSION = 'atlas.programmable-deposit-claim.v1' as const;
export const PROGRAMMABLE_DEPOSIT_REFERENCE = 'SFF3-017' as const;

export const PROGRAMMABLE_DEPOSIT_LIVE_ENABLED = false as const;
export const PROGRAMMABLE_DEPOSIT_PRODUCTION_ACTIVE = false as const;

export const PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS = Object.freeze({
  ISSUE_CLAIM: 'ATLAS_PROGRAMMABLE_DEPOSIT_ISSUE',
  TRANSFER_CLAIM: 'ATLAS_PROGRAMMABLE_DEPOSIT_TRANSFER',
  REDEEM_CLAIM: 'ATLAS_PROGRAMMABLE_DEPOSIT_REDEEM',
} as const);

export const PROGRAMMABLE_DEPOSIT_CLASSIFICATION = 'INSTITUTIONAL_DEPOSIT_CLAIM' as const;