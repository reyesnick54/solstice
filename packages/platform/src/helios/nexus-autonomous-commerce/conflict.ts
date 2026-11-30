export type ConflictOfInterestDisclosure = {
  readonly disclosingAgentRef: string;
  readonly affiliatedProviderRefs: readonly string[];
  readonly selectedProviderRef: string;
};

export function detectConflictOfInterest(input: ConflictOfInterestDisclosure): boolean {
  return input.affiliatedProviderRefs.includes(input.selectedProviderRef);
}

export function refuseUndisclosedConflict(input: ConflictOfInterestDisclosure): boolean {
  return detectConflictOfInterest(input);
}