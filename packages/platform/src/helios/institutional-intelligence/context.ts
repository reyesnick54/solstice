import type { UtcInstant } from '@solstice/domain';
import type { InstitutionalTreasuryState } from '../institutional-treasury/types.ts';
import type { InstitutionalIntelligenceContext } from './types.ts';

export function assembleInstitutionalIntelligenceContext(input: {
  readonly state: InstitutionalTreasuryState;
  readonly authorizedPrincipalId: string;
  readonly agentMandateRef: string;
  readonly authorizedFinancialAccounts: readonly string[];
  readonly pendingFinancialActions?: readonly string[];
  readonly riskRestrictions?: readonly string[];
  readonly maxEvidenceAgeMs?: bigint;
  readonly at: UtcInstant;
}): InstitutionalIntelligenceContext {
  const liquidityExposure: Record<string, bigint> = {};
  for (const row of input.state.currencyExposure) {
    liquidityExposure[row.currency] = row.netExposureMinor;
  }

  const obligations = Object.freeze([
    ...input.state.expectedIncoming.map((o) =>
      Object.freeze({
        obligationRef: o.obligationRef,
        currency: o.currency,
        amountMinor: o.amountMinor,
        dueAt: o.dueAt,
      }),
    ),
    ...input.state.expectedOutgoing.map((o) =>
      Object.freeze({
        obligationRef: o.obligationRef,
        currency: o.currency,
        amountMinor: o.amountMinor,
        dueAt: o.dueAt,
      }),
    ),
    ...input.state.pendingObligations.map((o) =>
      Object.freeze({
        obligationRef: o.obligationRef,
        currency: o.currency,
        amountMinor: o.amountMinor,
        dueAt: o.dueAt,
      }),
    ),
  ]);

  const policy = input.state.treasuryPolicies[0];
  const policyVersion = policy ? `${policy.policyId}@${policy.version}` : 'policy:unbound';

  return Object.freeze({
    contextId: `iic:${input.state.institutionId}:${Date.parse(input.at)}`,
    institutionId: input.state.institutionId,
    authorizedPrincipalId: input.authorizedPrincipalId,
    agentMandateRef: input.agentMandateRef,
    authorizedFinancialAccounts: Object.freeze([...input.authorizedFinancialAccounts]),
    verifiedFinancialStateRefs: Object.freeze(input.state.accounts.map((a) => a.evidenceRef)),
    accountBalanceFreshnessMs: input.maxEvidenceAgeMs ?? input.state.evidenceFreshnessMs,
    institutionalPolicyVersion: policyVersion,
    treasuryObligations: obligations,
    currencyExposure: Object.freeze([...input.state.currencyExposure]),
    liquidityExposure: Object.freeze(liquidityExposure),
    settlementProviderAvailability: Object.freeze(
      input.state.providerExposure.map((p) =>
        Object.freeze({
          providerId: p.providerId,
          currency: p.currency,
          available: !p.stale,
          stale: p.stale,
        }),
      ),
    ),
    counterpartyExposure: Object.freeze([...input.state.counterpartyExposure]),
    pendingFinancialActions: Object.freeze(input.pendingFinancialActions ?? []),
    riskRestrictions: Object.freeze(input.riskRestrictions ?? []),
    assembledAt: input.at,
    simulationOnly: true,
  });
}

export function buildVerifiedFinancialContextBundle(input: {
  readonly state: InstitutionalTreasuryState;
  readonly modelVersion: string;
  readonly policyRef: string;
  readonly at: UtcInstant;
  readonly extraAssumptions?: readonly { readonly key: string; readonly value: string }[];
  readonly missing?: readonly string[];
}): import('./types.ts').VerifiedFinancialContextBundle {
  const refs = input.state.accounts.map((a) => a.evidenceRef);
  const staleCutoff = Date.parse(input.at) - Number(input.state.evidenceFreshnessMs);
  const staleAccount = input.state.accounts.find((a) => Date.parse(a.evidenceObservedAt) < staleCutoff);
  const verificationStatus = staleAccount ? ('STALE' as const) : ('VERIFIED' as const);

  return Object.freeze({
    sourceFinancialRefs: Object.freeze([...refs]),
    evidenceTimestamp: input.at,
    verificationStatus,
    assumptions: Object.freeze([
      Object.freeze({ key: 'simulation_only', value: 'true' }),
      Object.freeze({ key: 'helios_no_execution', value: 'true' }),
      ...(input.extraAssumptions ?? []),
    ]),
    modelVersion: input.modelVersion,
    applicablePolicyRef: input.policyRef,
    knownUncertainty: 'Forecasts and route costs carry model and market uncertainty; not a guarantee.',
    missingInformation: Object.freeze(input.missing ?? []),
  });
}