/** Threshold testimony vault parameters (simulation only; capability LICENSE_REQUIRED). */

export const TESTIMONY_CUSTODIAN_COUNT = 5 as const;
export const TESTIMONY_SHARE_THRESHOLD = 3 as const;

/** Default custodian share x-coordinates (non-zero, distinct). */
export const TESTIMONY_CUSTODIAN_SHARE_INDEXES = Object.freeze([1, 2, 3, 4, 5] as const);

export const TESTIMONY_DATA_KEY_BYTES = 32 as const;

export const TESTIMONY_KEY_COMMITMENT_DOMAIN = 'sunrey/civic/testimony_data_key_commitment/v1' as const;

export const TESTIMONY_PLANE_ENABLED = false as const;

/** Set rotation schedule default; legalReviewState RESEARCH_REQUIRED. */
export const TESTIMONY_CUSTODIAN_SET_MAX_AGE_DAYS_DEFAULT = 365 as const;