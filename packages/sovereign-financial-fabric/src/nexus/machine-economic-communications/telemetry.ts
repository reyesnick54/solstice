import { createHash } from 'node:crypto';

import { payloadCommitmentMaterial } from './signing.ts';
import type { MachineMeasurementUnit } from './units.ts';
import type { NormalizedMachineTelemetry } from './types.ts';

export type RawTelemetryInput = {
  readonly measurementType: string;
  readonly measurementUnit: MachineMeasurementUnit;
  readonly measurementIntervalSeconds: number;
  readonly sourceDeviceRef: string;
  readonly observedAt: string;
  readonly calibrationRef?: string | null;
  readonly measurementUncertainty?: string | null;
  readonly authenticatedSourceRef: string;
  readonly valueMinor: string;
};

export function normalizeMachineTelemetry(
  input: RawTelemetryInput,
  observationId: string,
): NormalizedMachineTelemetry {
  const payloadDigest = payloadCommitmentMaterial({
    measurementType: input.measurementType,
    unit: input.measurementUnit,
    valueMinor: input.valueMinor,
    observedAt: input.observedAt,
    sourceDeviceRef: input.sourceDeviceRef,
  });
  return Object.freeze({
    observationId,
    measurementType: input.measurementType,
    measurementUnit: input.measurementUnit,
    measurementIntervalSeconds: input.measurementIntervalSeconds,
    sourceDeviceRef: input.sourceDeviceRef,
    observedAt: input.observedAt,
    calibrationRef: input.calibrationRef ?? null,
    measurementUncertainty: input.measurementUncertainty ?? null,
    authenticatedSourceRef: input.authenticatedSourceRef,
    observationStatus: 'PROVISIONAL',
    payloadDigest,
  });
}

export function telemetryDeduplicationKey(telemetry: NormalizedMachineTelemetry): string {
  return createHash('sha256')
    .update(telemetry.sourceDeviceRef)
    .update(telemetry.measurementType)
    .update(telemetry.measurementUnit)
    .update(telemetry.observedAt)
    .update(telemetry.payloadDigest)
    .digest('hex');
}