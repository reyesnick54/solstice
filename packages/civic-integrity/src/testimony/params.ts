/** Wave 10 testimony vault parameters — simulation only; never activatable in this wave. */

import type { CipLegalReviewState } from '../legal-review.ts';

export const TESTIMONY_VAULT_ENABLED = false as const;

export const TESTIMONY_VAULT_CAPABILITY_ID = 'skyrey-testimony-vault' as const;

export const TESTIMONY_SHAMIR_THRESHOLD = 3 as const;
export const TESTIMONY_SHAMIR_SHARE_COUNT = 5 as const;
export const TESTIMONY_MIN_CUSTODIAN_JURISDICTIONS = 3 as const;

export const TESTIMONY_LEGAL_REVIEW_STATE: CipLegalReviewState = 'RESEARCH_REQUIRED';