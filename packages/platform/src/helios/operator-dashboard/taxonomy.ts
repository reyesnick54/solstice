/** HELIOS operator dashboard — team-only read/control surface (simulation qualification). */

export const HELIOS_OPERATOR_DASHBOARD_SCHEMA = 'sunrey.helios.operator-dashboard.v1' as const;

export const HELIOS_EXECUTION_LABELS = Object.freeze(['PAPER', 'LIVE'] as const);
export type HeliosExecutionLabel = (typeof HELIOS_EXECUTION_LABELS)[number];

export const HELIOS_OPERATOR_KILL_SCOPES = Object.freeze(['GLOBAL', 'STRATEGY', 'VENUE'] as const);
export type HeliosOperatorKillScope = (typeof HELIOS_OPERATOR_KILL_SCOPES)[number];

export const HELIOS_OPERATOR_KILL_REASON_CODES = Object.freeze([
  'OPERATOR_MANUAL_HALT',
  'MARKET_DATA_STALE',
  'VENUE_DEGRADED',
  'RISK_LIMIT_BREACH',
  'RECONCILIATION_REQUIRED',
  'INCIDENT_RESPONSE',
  'MANDATE_REVIEW',
  'SCHEDULED_MAINTENANCE',
] as const);

export type HeliosOperatorKillReasonCode = (typeof HELIOS_OPERATOR_KILL_REASON_CODES)[number];

export const HELIOS_OPERATOR_AUDIT_KINDS = Object.freeze([
  'KILL_SWITCH_ENGAGED',
  'KILL_SWITCH_DISENGAGED',
  'MANDATE_APPROVAL_RECORDED',
] as const);

export type HeliosOperatorAuditKind = (typeof HELIOS_OPERATOR_AUDIT_KINDS)[number];