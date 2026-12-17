import { createHash, randomUUID } from 'node:crypto';

import {
  REYBEAM_OBSERVABILITY_PLANE,
  REYBEAM_OBSERVABILITY_SCHEMA_VERSION,
  type ReyBeamLogSeverity,
  type ReyBeamMetricSample,
  type ReyBeamSpanRecord,
  type ReyBeamStructuredLogRecord,
} from './types.ts';
import { assertSafeReyBeamTelemetryRecord, lowCardinalityReyBeamLabels } from './privacy.ts';

export class ReyBeamMetricRegistry {
  readonly #samples: ReyBeamMetricSample[] = [];

  observe(name: string, value: bigint, labels: Record<string, string> = {}): void {
    const safe = lowCardinalityReyBeamLabels(labels);
    const sample = Object.freeze({ name, value, labels: Object.freeze(safe) });
    assertSafeReyBeamTelemetryRecord(sample, 'metrics');
    this.#samples.push(sample);
  }

  snapshot(): readonly ReyBeamMetricSample[] {
    return this.#samples.slice();
  }

  prometheusText(): string {
    return this.#samples
      .map((sample) => {
        const labelPairs = Object.entries(sample.labels)
          .map(([key, value]) => `${key}="${value}"`)
          .join(',');
        const suffix = labelPairs.length > 0 ? `{${labelPairs}}` : '';
        return `${sample.name}${suffix} ${sample.value.toString()}`;
      })
      .join('\n');
  }
}

export class ReyBeamTraceCollector {
  readonly #spans: ReyBeamSpanRecord[] = [];

  start(
    name: string,
    service: string,
    parent?: ReyBeamSpanRecord,
    attributes: Record<string, string> = {},
  ): ReyBeamSpanRecord {
    const span: ReyBeamSpanRecord = Object.freeze({
      traceId: parent?.traceId ?? createHash('sha256').update(randomUUID()).digest('hex').slice(0, 32),
      spanId: createHash('sha256').update(randomUUID()).digest('hex').slice(0, 16),
      parentSpanId: parent?.spanId ?? null,
      name,
      service,
      attributes: Object.freeze({ ...attributes }),
    });
    assertSafeReyBeamTelemetryRecord(span, 'traces');
    this.#spans.push(span);
    return span;
  }

  spans(): readonly ReyBeamSpanRecord[] {
    return this.#spans.slice();
  }
}

export class ReyBeamStructuredLogSink {
  readonly #records: ReyBeamStructuredLogRecord[] = [];

  emit(input: {
    readonly service: string;
    readonly severity: ReyBeamLogSeverity;
    readonly message: string;
    readonly correlationId: string;
    readonly traceId: string;
    readonly requestId: string;
    readonly attributes?: Record<string, string>;
  }): ReyBeamStructuredLogRecord {
    const record: ReyBeamStructuredLogRecord = Object.freeze({
      schema: REYBEAM_OBSERVABILITY_SCHEMA_VERSION,
      plane: REYBEAM_OBSERVABILITY_PLANE,
      service: input.service,
      severity: input.severity,
      message: input.message,
      correlationId: input.correlationId,
      traceId: input.traceId,
      requestId: input.requestId,
      attributes: Object.freeze({ ...(input.attributes ?? {}) }),
    });
    assertSafeReyBeamTelemetryRecord(record, 'logs');
    this.#records.push(record);
    return record;
  }

  records(): readonly ReyBeamStructuredLogRecord[] {
    return this.#records.slice();
  }
}

export type ReyBeamObservabilityBundle = Readonly<{
  readonly metrics: ReyBeamMetricRegistry;
  readonly traces: ReyBeamTraceCollector;
  readonly logs: ReyBeamStructuredLogSink;
}>;

export function createReyBeamObservabilityBundle(): ReyBeamObservabilityBundle {
  return Object.freeze({
    metrics: new ReyBeamMetricRegistry(),
    traces: new ReyBeamTraceCollector(),
    logs: new ReyBeamStructuredLogSink(),
  });
}