/**
 * Optional future relay service compensation — interfaces only.
 * Does not mint, stake, or issue network cryptocurrency.
 */

export const NEXUS_COMPENSATION_INTERFACE_SCHEMA = 'sunrey.nexus.compensation-future.v1' as const;

export type NexusCompensationChannel =
  | { readonly kind: 'CONTRACTED_FIAT_SERVICE_PAYMENT'; readonly invoiceRef: string }
  | { readonly kind: 'AUTHORIZED_NATIVE_INVENTORY'; readonly asset: 'SR' | 'MR'; readonly authorizationRef: string }
  | { readonly kind: 'ENTERPRISE_NETWORK_AGREEMENT'; readonly agreementRef: string };

export type NexusCompensationEligibility = {
  readonly schemaVersion: typeof NEXUS_COMPENSATION_INTERFACE_SCHEMA;
  readonly operatorRef: string;
  readonly eligible: boolean;
  readonly channelsPermitted: readonly NexusCompensationChannel['kind'][];
  readonly unfundedRewardObligations: false;
  readonly automaticIssuance: false;
};

export function evaluateRelayCompensationEligibility(operatorRef: string): NexusCompensationEligibility {
  return Object.freeze({
    schemaVersion: NEXUS_COMPENSATION_INTERFACE_SCHEMA,
    operatorRef,
    eligible: false,
    channelsPermitted: Object.freeze([]),
    unfundedRewardObligations: false,
    automaticIssuance: false,
  });
}