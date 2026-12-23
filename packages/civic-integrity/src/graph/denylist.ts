/**
 * Political-data field denylist for CIP invariant I2/I7.
 * Exported for architectural linters (see tools/architectural-linter/src/skyrey-constitution.ts).
 */
export const CIVIC_POLITICAL_DATA_FIELD_DENYLIST = Object.freeze([
  'affiliation',
  'ballotPreference',
  'belief',
  'campaignDonation',
  'ideology',
  'opinion',
  'party',
  'partyAffiliation',
  'partyId',
  'party_affiliation',
  'politicalAffiliation',
  'political_affiliation',
  'politicalBelief',
  'political_belief',
  'politicalOpinion',
  'political_opinion',
  'politicalParty',
  'political_party',
  'politicalView',
  'political_view',
  'politicalVote',
  'political_vote',
  'religiousBelief',
  'vote',
  'voteChoice',
  'votedFor',
  'voted_for',
  'voterIntent',
  'voter_intent',
  'worldview',
] as const);

/** Historical export name used by `@solstice/civic-integrity/graph` and CI guards. */
export const CIVIC_GRAPH_FIELD_DENYLIST = CIVIC_POLITICAL_DATA_FIELD_DENYLIST;

export type CivicPoliticalDataField = (typeof CIVIC_POLITICAL_DATA_FIELD_DENYLIST)[number];
export type CivicGraphDeniedField = CivicPoliticalDataField;

/**
 * Substrings refused in measure domain taxonomy ids and labels (P8.1 — not party/ideology/campaign vocabulary).
 */
export const CIVIC_POLITICAL_TAXONOMY_TERM_DENYLIST = Object.freeze([
  'campaign',
  'conservative',
  'democrat',
  'election',
  'electoral',
  'gop',
  'ideology',
  'labour',
  'left-wing',
  'left_wing',
  'leftwing',
  'liberal',
  'partisan',
  'political-party',
  'political_party',
  'republican',
  'right-wing',
  'right_wing',
  'rightwing',
  'socialist',
  'tory',
] as const);

export type CivicPoliticalTaxonomyTerm = (typeof CIVIC_POLITICAL_TAXONOMY_TERM_DENYLIST)[number];

/**
 * Field names that identify a natural person as a civic graph subject (I2).
 */
export const CIVIC_NATURAL_PERSON_SUBJECT_FIELD_DENYLIST = Object.freeze([
  'citizenId',
  'citizen_id',
  'dateOfBirth',
  'date_of_birth',
  'fullName',
  'full_name',
  'givenName',
  'given_name',
  'humanId',
  'human_id',
  'individualId',
  'individual_id',
  'legalName',
  'legal_name',
  'naturalPerson',
  'natural_person',
  'nationalId',
  'national_id',
  'personId',
  'person_id',
  'personalName',
  'personal_name',
  'surname',
  'voterId',
  'voter_id',
] as const);

export const CIVIC_FORBIDDEN_SUBJECT_TYPES = Object.freeze([
  'PERSON',
  'NATURAL_PERSON',
  'INDIVIDUAL',
  'HUMAN',
  'CITIZEN',
  'VOTER',
] as const);

/**
 * Wave 4 L1: conduct recording must not carry verdict, score, or fulfilment fields (I1, I4).
 * Claimed fulfilment/breach belongs in Wave 5+ only.
 */
export const CIVIC_EVALUATION_FIELD_DENYLIST = Object.freeze([
  'breaksCommitment',
  'commitmentBroken',
  'commitmentFulfilled',
  'commitmentScore',
  'commitmentStatus',
  'conductGap',
  'conductScore',
  'evaluated',
  'evaluation',
  'evaluationOutcome',
  'fulfilled',
  'fulfilment',
  'fulfillment',
  'fulfilsCommitment',
  'fulfillsCommitment',
  'gapRatio',
  'institutionRank',
  'institutionRanking',
  'institutionScore',
  'rank',
  'ranking',
  'score',
  'verdict',
  'violatesCommitment',
] as const);

export type CivicEvaluationField = (typeof CIVIC_EVALUATION_FIELD_DENYLIST)[number];