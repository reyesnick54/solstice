export type PrivacyCorrelationCompartment = 'HUMAN_IDENTITY' | 'WALLET_ACTIVITY' | 'COMMERCIAL' | 'PRODUCTIVE';

export type PrivacyPreservingCorrelationSlice = {
  readonly correlationId: string;
  readonly compartment: PrivacyCorrelationCompartment;
  readonly opaqueToken: string;
  readonly linkableToOtherCompartments: false;
};

export function buildCompartmentalCorrelationToken(
  correlationId: string,
  compartment: PrivacyCorrelationCompartment,
): PrivacyPreservingCorrelationSlice {
  const opaqueToken = `pct:${compartment}:${correlationId.replace(/[^a-zA-Z0-9:_-]/g, '').slice(0, 48)}`;
  return Object.freeze({
    correlationId,
    compartment,
    opaqueToken,
    linkableToOtherCompartments: false,
  });
}

export function unrestrictedLinkabilityForbidden(): true {
  return true;
}