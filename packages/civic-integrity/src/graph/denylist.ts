/**
 * Exported civic-integrity types must not declare these fields (CIP I2).
 */
export const CIVIC_GRAPH_FIELD_DENYLIST = Object.freeze([
  'politicalOpinion',
  'politicalAffiliation',
  'partyAffiliation',
  'partyId',
  'voteChoice',
  'ballotPreference',
  'religiousBelief',
  'ideology',
  'campaignDonation',
] as const);

export type CivicGraphDeniedField = (typeof CIVIC_GRAPH_FIELD_DENYLIST)[number];