export const HELIOS_RULE_STRATEGIES_SCHEMA = 'sunrey.helios.rule-strategies.v1' as const;

export const OVERLAY_FLAG_KINDS = Object.freeze(['VETO_CANDIDATE', 'SUPPORT'] as const);

export type OverlayFlagKind = (typeof OVERLAY_FLAG_KINDS)[number];

export const HELIOS_RULE_STRATEGIES_QUALIFIED = 'HELIOS_RULE_STRATEGIES_QUALIFIED' as const;
export const HELIOS_RULE_STRATEGIES_BLOCKED = 'HELIOS_RULE_STRATEGIES_BLOCKED' as const;