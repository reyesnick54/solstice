/** L2 claim taxonomy (Wave 5). VALUE is attributed stance only — never verified. */

export const CIP_CLAIM_KINDS = ['FACT', 'VIEW', 'VALUE'] as const;
export type CipClaimKind = (typeof CIP_CLAIM_KINDS)[number];

export const CIP_MODEL_CONTROL_STATES = ['ACTIVE', 'SUSPENDED', 'KILL_SWITCH'] as const;
export type CipModelControlState = (typeof CIP_MODEL_CONTROL_STATES)[number];

export type CipCalibratedConfidenceQ32 = bigint;