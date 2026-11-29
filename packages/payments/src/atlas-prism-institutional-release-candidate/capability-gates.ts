export type InstitutionCapabilityGate = {
  readonly institutionId: string;
  readonly jurisdiction: string;
  readonly technicalImplementation: boolean;
  readonly regulatoryQualification: boolean;
  readonly counselConfirmation: boolean;
};

export function institutionCapabilityAvailable(gate: InstitutionCapabilityGate): boolean {
  return gate.technicalImplementation && gate.regulatoryQualification && gate.counselConfirmation;
}

export function evaluateIntegratedCapability(
  gates: readonly InstitutionCapabilityGate[],
  institutionId: string,
  capability: string,
): { readonly available: boolean; readonly reason: string } {
  const gate = gates.find((row) => row.institutionId === institutionId);
  if (!gate) {
    return Object.freeze({ available: false, reason: `NO_GATE:${capability}` });
  }
  if (!institutionCapabilityAvailable(gate)) {
    return Object.freeze({ available: false, reason: 'APPROVALS_INCOMPLETE' });
  }
  return Object.freeze({ available: true, reason: 'QUALIFIED_SIMULATION' });
}