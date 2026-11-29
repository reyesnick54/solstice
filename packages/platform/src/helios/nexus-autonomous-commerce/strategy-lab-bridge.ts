/** Strategy Lab research hook for commercial negotiation and resource allocation (simulation only). */

export type StrategyLabCommerceResearchCapsule = {
  readonly capsuleId: string;
  readonly researchTopic: 'COMMERCIAL_NEGOTIATION' | 'RESOURCE_ALLOCATION';
  readonly hypothesisUtf8: string;
  readonly simulationOnly: true;
};

export function proposeStrategyLabCommerceResearch(
  topic: StrategyLabCommerceResearchCapsule['researchTopic'],
): StrategyLabCommerceResearchCapsule {
  return Object.freeze({
    capsuleId: `slcc_${topic.toLowerCase()}`,
    researchTopic: topic,
    hypothesisUtf8:
      topic === 'COMMERCIAL_NEGOTIATION'
        ? 'Evaluate bounded multi-attribute RFQ strategies under mandate constraints'
        : 'Evaluate productive capacity reservation policies under delivery risk',
    simulationOnly: true,
  });
}