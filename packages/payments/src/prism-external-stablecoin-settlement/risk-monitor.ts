import type { UtcInstant } from '../../../domain/src/time.ts';

import type { ApprovedSettlementInstrument } from './instrument-config.ts';
import { instrumentUsable } from './instrument-config.ts';

export type StablecoinRiskSignalKind =
  | 'DEPEG_EVENT'
  | 'ISSUER_RESTRICTION'
  | 'REDEMPTION_SUSPENSION'
  | 'NETWORK_CONGESTION'
  | 'NETWORK_FINALITY_CHANGE'
  | 'PROVIDER_OUTAGE'
  | 'COUNTERPARTY_EXPOSURE'
  | 'ABNORMAL_CONVERSION_SPREAD'
  | 'UNSUPPORTED_CONTRACT_MIGRATION'
  | 'REGULATORY_CAPABILITY_RESTRICTION';

export type StablecoinRiskSignal = {
  readonly signalId: string;
  readonly kind: StablecoinRiskSignalKind;
  readonly instrumentKey: string | null;
  readonly providerId: string | null;
  readonly severity: 'ADVISORY' | 'RESTRICT_NEW' | 'BLOCK_ALL';
  readonly observedAt: UtcInstant;
  readonly detail: string;
};

export type RiskRestrictionDecision =
  | { readonly restricted: false }
  | { readonly restricted: true; readonly code: StablecoinRiskSignalKind; readonly severity: StablecoinRiskSignal['severity'] };

const activeSignals: StablecoinRiskSignal[] = [];

export function recordStablecoinRiskSignal(signal: StablecoinRiskSignal): void {
  activeSignals.push(Object.freeze({ ...signal }));
}

export function listActiveRiskSignals(limit = 64): readonly StablecoinRiskSignal[] {
  return Object.freeze(activeSignals.slice(-limit));
}

export function resetStablecoinRiskSignalsForTests(): void {
  activeSignals.length = 0;
}

export function evaluateInstrumentRiskRestrictions(
  instrument: ApprovedSettlementInstrument,
  nowUtc: UtcInstant,
): RiskRestrictionDecision {
  if (!instrumentUsable(instrument)) {
    return { restricted: true, code: 'UNSUPPORTED_CONTRACT_MIGRATION', severity: 'BLOCK_ALL' };
  }
  const hits = activeSignals.filter(
    (row) =>
      row.severity !== 'ADVISORY' &&
      (row.instrumentKey === instrument.instrumentKey ||
        row.providerId === instrument.supportedProviderId ||
        row.instrumentKey === null),
  );
  if (hits.length === 0) {
    return { restricted: false };
  }
  const blocking = hits.find((row) => row.severity === 'BLOCK_ALL');
  if (blocking) {
    return { restricted: true, code: blocking.kind, severity: 'BLOCK_ALL' };
  }
  const restrict = hits.find((row) => row.severity === 'RESTRICT_NEW');
  if (restrict) {
    void nowUtc;
    return { restricted: true, code: restrict.kind, severity: 'RESTRICT_NEW' };
  }
  return { restricted: false };
}