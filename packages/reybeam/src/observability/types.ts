import { brandAs, type Brand } from '@solstice/domain';

export const REYBEAM_OBSERVABILITY_SCHEMA_VERSION = 1 as const;
export const REYBEAM_OBSERVABILITY_PLANE = 'REYBEAM_SIMULATION' as const;
/** Wave 5 — observability, API wiring, and ops hardening (simulation). */
export const REYBEAM_OBSERVABILITY_WAVE = 5 as const;

export type ReyBeamCorrelationId = Brand<string, 'ReyBeamCorrelationId'>;

export function asReyBeamCorrelationId(value: string): ReyBeamCorrelationId {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new TypeError('ReyBeamCorrelationId must be a non-empty string');
  }
  if (trimmed.length > 128) {
    throw new TypeError('ReyBeamCorrelationId exceeds maximum length');
  }
  return brandAs<string, 'ReyBeamCorrelationId'>(trimmed);
}

export type ReyBeamLogSeverity = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

export type ReyBeamStructuredLogRecord = Readonly<{
  readonly schema: typeof REYBEAM_OBSERVABILITY_SCHEMA_VERSION;
  readonly plane: typeof REYBEAM_OBSERVABILITY_PLANE;
  readonly service: string;
  readonly severity: ReyBeamLogSeverity;
  readonly message: string;
  readonly correlationId: string;
  readonly traceId: string;
  readonly requestId: string;
  readonly attributes: Readonly<Record<string, string>>;
}>;

export type ReyBeamMetricSample = Readonly<{
  readonly name: string;
  readonly value: bigint;
  readonly labels: Readonly<Record<string, string>>;
}>;

export type ReyBeamSpanRecord = Readonly<{
  readonly traceId: string;
  readonly spanId: string;
  readonly parentSpanId: string | null;
  readonly name: string;
  readonly service: string;
  readonly attributes: Readonly<Record<string, string>>;
}>;

export const REYBEAM_OFFLINE_TRANSFER_TRACE_MILESTONES = [
  'reybeam.action_intent.materialize',
  'reybeam.kernel.authorization',
  'reybeam.execution_authority.verify',
  'reybeam.ledger.post_journal',
  'reybeam.settlement.stamp',
  'reybeam.evidence.seal',
] as const;

export type ReyBeamOfflineTransferTraceMilestone = (typeof REYBEAM_OFFLINE_TRANSFER_TRACE_MILESTONES)[number];

export const REYBEAM_GATEWAY_METRIC_NAMES = [
  'reybeam_gateway_requests_total',
  'reybeam_gateway_request_errors_total',
  'reybeam_offline_settlement_attempts_total',
  'reybeam_offline_settlement_refusals_total',
] as const;