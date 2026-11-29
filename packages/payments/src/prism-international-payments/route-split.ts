import type { InternationalRouteSplitAuthorization } from './types.ts';

export function evaluateRouteSplitAuthorization(input: {
  readonly customerAuthorized: boolean;
  readonly providerCapabilitiesOk: boolean;
  readonly amountMinor: bigint;
  readonly perLegLimitMinor: bigint;
  readonly reconciliationPlanRef: string;
  readonly complianceControlsOk: boolean;
  readonly bypassIntentDetected: boolean;
}): InternationalRouteSplitAuthorization {
  if (input.bypassIntentDetected) {
    return Object.freeze({
      customerAuthorized: input.customerAuthorized,
      providerCapabilitiesOk: input.providerCapabilitiesOk,
      withinApprovedLimits: false,
      reconciliationPlanRef: input.reconciliationPlanRef,
      complianceControlsOk: input.complianceControlsOk,
      permitted: false,
      reason: 'route_split_bypass_prohibited',
    });
  }
  const withinApprovedLimits = input.amountMinor <= input.perLegLimitMinor;
  const permitted =
    input.customerAuthorized &&
    input.providerCapabilitiesOk &&
    withinApprovedLimits &&
    input.complianceControlsOk &&
    input.reconciliationPlanRef.length > 0;
  return Object.freeze({
    customerAuthorized: input.customerAuthorized,
    providerCapabilitiesOk: input.providerCapabilitiesOk,
    withinApprovedLimits,
    reconciliationPlanRef: input.reconciliationPlanRef,
    complianceControlsOk: input.complianceControlsOk,
    permitted,
    reason: permitted ? 'route_split_permitted' : 'route_split_denied',
  });
}