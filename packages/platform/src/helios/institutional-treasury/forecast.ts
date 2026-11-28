import { asUtcInstant, type UtcInstant } from '../../../../domain/src/time.ts';
import { cashFlowForecastIdFor } from './ids.ts';
import { FORECAST_METHODS, HORIZON_MS, type ForecastHorizon, type ForecastMethod } from './taxonomy.ts';
import type { CashFlowForecast, CashFlowForecastPoint, InstitutionalTreasuryState } from './types.ts';

const MS_HOUR = 60n * 60n * 1000n;

function horizonMsFor(horizon: ForecastHorizon, configuredMs: bigint): bigint {
  if (horizon === 'INSTITUTION_CONFIGURED') {
    if (configuredMs <= 0n) {
      throw new Error('institution-configured horizon requires positive horizonMs');
    }
    return configuredMs;
  }
  return HORIZON_MS[horizon];
}

function scheduledNetMinor(state: InstitutionalTreasuryState, currency: string, horizonMs: bigint, from: UtcInstant): bigint {
  const end = Date.parse(from) + Number(horizonMs);
  let inbound = 0n;
  let outbound = 0n;
  for (const row of [...state.expectedIncoming, ...state.pendingObligations]) {
    if (row.currency !== currency || row.direction !== 'INBOUND') continue;
    if (Date.parse(row.dueAt) <= end) inbound += row.amountMinor;
  }
  for (const row of [...state.expectedOutgoing, ...state.pendingObligations]) {
    if (row.currency !== currency || row.direction !== 'OUTBOUND') continue;
    if (Date.parse(row.dueAt) <= end) outbound += row.amountMinor;
  }
  return inbound - outbound;
}

function openingMinor(state: InstitutionalTreasuryState, currency: string): bigint {
  const row = state.currencyExposure.find((c) => c.currency === currency);
  return row?.verifiedAvailableMinor ?? 0n;
}

function buildPoints(
  from: UtcInstant,
  horizonMs: bigint,
  opening: bigint,
  netSlopePerHour: bigint,
): readonly CashFlowForecastPoint[] {
  const steps = Number(horizonMs / MS_HOUR);
  const capped = Math.min(Math.max(steps, 1), 48);
  const points: CashFlowForecastPoint[] = [];
  for (let i = 0; i <= capped; i += 1) {
    const atMs = Date.parse(from) + (i * Number(MS_HOUR));
    const at = asUtcInstant(new Date(atMs).toISOString());
    const delta = netSlopePerHour * BigInt(i);
    const net = opening + delta;
    points.push(
      Object.freeze({
        at,
        netPositionMinor: net,
        inboundMinor: delta > 0n ? delta : 0n,
        outboundMinor: delta < 0n ? -delta : 0n,
      }),
    );
  }
  return Object.freeze(points);
}

function movingAverageOverlay(scheduledNet: bigint): bigint {
  const damped = (scheduledNet * 9n) / 10n;
  return scheduledNet + damped / 20n;
}

function compareErrors(baselineEnding: bigint, modelEnding: bigint, actualProxy: bigint): { baseline: number; model: number } {
  const denom = actualProxy === 0n ? 1n : (actualProxy < 0n ? -actualProxy : actualProxy);
  const baseErr = Number(((baselineEnding - actualProxy) * 10_000n) / denom);
  const modelErr = Number(((modelEnding - actualProxy) * 10_000n) / denom);
  return { baseline: Math.abs(baseErr), model: Math.abs(modelErr) };
}

export function buildCashFlowForecast(input: {
  readonly state: InstitutionalTreasuryState;
  readonly currency: string;
  readonly horizon: ForecastHorizon;
  readonly method: ForecastMethod;
  readonly institutionHorizonMs?: bigint;
  readonly seed: string;
}): CashFlowForecast {
  const horizonMs = horizonMsFor(input.horizon, input.institutionHorizonMs ?? 0n);
  const opening = openingMinor(input.state, input.currency);
  const scheduledNet = scheduledNetMinor(input.state, input.currency, horizonMs, input.state.asOf);
  const baselineEnding = opening + scheduledNet;
  const modelEnding =
    input.method === FORECAST_METHODS.DETERMINISTIC_BASELINE
      ? baselineEnding
      : input.method === FORECAST_METHODS.MOVING_AVERAGE
        ? opening + movingAverageOverlay(scheduledNet)
        : input.method === FORECAST_METHODS.SCHEDULED_OBLIGATION_SUM
          ? opening + scheduledNet
          : opening + movingAverageOverlay(scheduledNet);

  const netSlope = horizonMs === 0n ? 0n : (modelEnding - opening) * MS_HOUR / horizonMs;
  const points = buildPoints(input.state.asOf, horizonMs, opening, netSlope);
  const actualProxy = scheduledNet + opening;
  const errors = compareErrors(baselineEnding, modelEnding, actualProxy);

  const spread = (modelEnding - opening) / 10n;
  const uncertainty = Object.freeze({
    confidenceBps: input.method === FORECAST_METHODS.DETERMINISTIC_BASELINE ? 7_500 : 6_200,
    lowerBoundMinor: modelEnding - (spread < 0n ? -spread : spread),
    pointEstimateMinor: modelEnding,
    upperBoundMinor: modelEnding + (spread < 0n ? -spread : spread),
    method: input.method,
  });

  return Object.freeze({
    forecastId: cashFlowForecastIdFor(`${input.seed}_${input.currency}_${input.horizon}`),
    institutionId: input.state.institutionId,
    currency: input.currency,
    horizon: input.horizon,
    horizonMs,
    method: input.method,
    baselineMethod: FORECAST_METHODS.DETERMINISTIC_BASELINE,
    baselineErrorBps: errors.baseline,
    modelErrorBps: errors.model,
    beatsBaseline: errors.model <= errors.baseline,
    points,
    uncertainty,
    assumptions: Object.freeze([
      Object.freeze({ key: 'environment', value: 'simulation' }),
      Object.freeze({ key: 'method', value: input.method }),
      Object.freeze({ key: 'scheduled_obligations_included', value: 'true' }),
    ]),
    sourceEvidenceRefs: Object.freeze(input.state.accounts.map((a) => a.evidenceRef)),
    generatedAt: input.state.asOf,
    predictiveClaim: true,
  });
}

export function buildHorizonForecastSuite(input: {
  readonly state: InstitutionalTreasuryState;
  readonly currency: string;
  readonly configuredHorizonMs?: bigint;
  readonly seed: string;
}): readonly CashFlowForecast[] {
  const horizons: ForecastHorizon[] = ['INTRADAY', 'HOURS_24', 'DAYS_7', 'DAYS_30', 'INSTITUTION_CONFIGURED'];
  return Object.freeze(
    horizons.map((horizon) => {
      const method =
        horizon === 'INTRADAY'
          ? FORECAST_METHODS.DETERMINISTIC_BASELINE
          : horizon === 'HOURS_24'
            ? FORECAST_METHODS.SCHEDULED_OBLIGATION_SUM
            : FORECAST_METHODS.HELIOS_BLEND;
      return buildCashFlowForecast({
        state: input.state,
        currency: input.currency,
        horizon,
        method,
        institutionHorizonMs: input.configuredHorizonMs ?? 14n * 24n * 60n * 60n * 1000n,
        seed: input.seed,
      });
    }),
  );
}