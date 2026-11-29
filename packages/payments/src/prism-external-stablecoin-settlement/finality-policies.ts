import type { ApprovedSettlementInstrument } from './instrument-config.ts';

export type ProviderFinalityPolicy = {
  readonly providerId: string;
  readonly externalNetworkId: string;
  readonly requiredConfirmations: number;
  readonly provisionalWindowSeconds: number;
  readonly reversibleUntilFinal: boolean;
  readonly providerAttestationRequired: true;
};

export const SIMULATION_FINALITY_POLICIES: readonly ProviderFinalityPolicy[] = Object.freeze([
  Object.freeze({
    providerId: 'prism-stablecoin-sim-circle',
    externalNetworkId: 'ethereum-simulation',
    requiredConfirmations: 12,
    provisionalWindowSeconds: 600,
    reversibleUntilFinal: true,
    providerAttestationRequired: true as const,
  }),
  Object.freeze({
    providerId: 'prism-stablecoin-sim-bridge',
    externalNetworkId: 'base-simulation',
    requiredConfirmations: 20,
    provisionalWindowSeconds: 900,
    reversibleUntilFinal: true,
    providerAttestationRequired: true as const,
  }),
  Object.freeze({
    providerId: 'prism-stablecoin-sim-bvnk',
    externalNetworkId: 'solana-simulation',
    requiredConfirmations: 32,
    provisionalWindowSeconds: 45,
    reversibleUntilFinal: false,
    providerAttestationRequired: true as const,
  }),
  Object.freeze({
    providerId: 'prism-settlement-sim',
    externalNetworkId: 'ethereum-simulation',
    requiredConfirmations: 12,
    provisionalWindowSeconds: 600,
    reversibleUntilFinal: true,
    providerAttestationRequired: true as const,
  }),
]);

export function finalityPolicyFor(
  providerId: string,
  networkId: string,
): ProviderFinalityPolicy | null {
  return (
    SIMULATION_FINALITY_POLICIES.find(
      (row) => row.providerId === providerId && row.externalNetworkId === networkId,
    ) ?? null
  );
}

export function confirmationsSatisfied(
  policy: ProviderFinalityPolicy,
  observedConfirmations: number,
): boolean {
  return observedConfirmations >= policy.requiredConfirmations;
}

export function instrumentFinalityRequirement(instrument: ApprovedSettlementInstrument): number {
  const policy = finalityPolicyFor(instrument.supportedProviderId, instrument.externalNetworkId);
  if (policy) {
    return Math.max(policy.requiredConfirmations, instrument.requiredFinalityConfirmations);
  }
  return instrument.requiredFinalityConfirmations;
}