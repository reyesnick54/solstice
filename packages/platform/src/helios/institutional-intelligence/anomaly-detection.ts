import type { UtcInstant } from '@solstice/domain';
import type { InstitutionalTreasuryState } from '../institutional-treasury/types.ts';
import { ANOMALY_SIGNAL_CLASSES } from './taxonomy.ts';
import type { AnomalyInvestigationSignal } from './types.ts';

export function detectInstitutionalFinancialAnomalies(input: {
  readonly state: InstitutionalTreasuryState;
  readonly at: UtcInstant;
  readonly expectedUsdAvailableMinor?: bigint;
  readonly unauthorizedAgentIds?: readonly string[];
}): readonly AnomalyInvestigationSignal[] {
  const signals: AnomalyInvestigationSignal[] = [];
  const usd = input.state.accounts.find((a) => a.currency === 'USD');

  if (usd && input.expectedUsdAvailableMinor !== undefined && usd.verifiedAvailableMinor !== input.expectedUsdAvailableMinor) {
    signals.push(
      Object.freeze({
        signalId: `anom:bal:${input.state.institutionId}`,
        institutionId: input.state.institutionId,
        signalClass: ANOMALY_SIGNAL_CLASSES.UNEXPECTED_BALANCE_CHANGE,
        severity: 'MEDIUM',
        investigativeOnly: true,
        notProofOfMisconduct: true,
        description: 'Verified USD balance differs from prior snapshot expectation.',
        evidenceRefs: Object.freeze([usd.evidenceRef]),
        detectedAt: input.at,
      }),
    );
  }

  for (const o of input.state.expectedOutgoing) {
    if (o.amountMinor > 50_000_000n) {
      signals.push(
        Object.freeze({
          signalId: `anom:obl:${o.obligationRef}`,
          institutionId: input.state.institutionId,
          signalClass: ANOMALY_SIGNAL_CLASSES.UNUSUAL_OBLIGATION,
          severity: 'HIGH',
          investigativeOnly: true,
          notProofOfMisconduct: true,
          description: `Large scheduled outbound obligation ${o.obligationRef}`,
          evidenceRefs: Object.freeze([]),
          detectedAt: input.at,
        }),
      );
    }
  }

  const staleProvider = input.state.providerExposure.find((p) => p.stale);
  if (staleProvider) {
    signals.push(
      Object.freeze({
        signalId: `anom:prov:${staleProvider.providerId}`,
        institutionId: input.state.institutionId,
        signalClass: ANOMALY_SIGNAL_CLASSES.SETTLEMENT_DISCREPANCY,
        severity: 'LOW',
        investigativeOnly: true,
        notProofOfMisconduct: true,
        description: `Stale provider quote from ${staleProvider.providerId}`,
        evidenceRefs: Object.freeze([]),
        detectedAt: input.at,
      }),
    );
  }

  for (const agentId of input.unauthorizedAgentIds ?? []) {
    signals.push(
      Object.freeze({
        signalId: `anom:agent:${agentId}`,
        institutionId: input.state.institutionId,
        signalClass: ANOMALY_SIGNAL_CLASSES.POTENTIAL_UNAUTHORIZED_AGENT,
        severity: 'HIGH',
        investigativeOnly: true,
        notProofOfMisconduct: true,
        description: `Agent ${agentId} observed without active mandate binding`,
        evidenceRefs: Object.freeze([]),
        detectedAt: input.at,
      }),
    );
  }

  return Object.freeze(signals);
}