export const VDEL_REFERENCE = 'SFF3-047' as const;
export const VDEL_SCHEMA_VERSION = 'sunrey.nexus.verified-delivery.v1' as const;
export const VDEL_PROTOCOL_VERSION = '1.0.0' as const;
export const VDEL_SIGNATURE_DOMAIN = 'SFF_NEXUS_VERIFIED_DELIVERY_V1' as const;
export const VDEL_SIGNATURE_ALGORITHM = 'HMAC-SHA256-SIMULATION' as const;
export const VDEL_COMMITMENT_DOMAIN = 'SFF_CONTRACTUAL_DELIVERY_V1' as const;
export type VdelHashDomain = typeof VDEL_COMMITMENT_DOMAIN | typeof VDEL_SIGNATURE_DOMAIN;

export const VDEL_CAPABILITY_ID = 'sunrey-nexus-verified-delivery' as const;

export const VDEL_PRODUCTION_ACTIVE = false as const;
export const VDEL_MAY_ISSUE_MR = false as const;
export const VDEL_MAY_POST_JOURNAL = false as const;
export const VDEL_MAY_ISSUE_EXECUTION_AUTHORITY = false as const;