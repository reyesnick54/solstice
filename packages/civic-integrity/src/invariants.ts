/** Civic Integrity Protocol invariant identifiers (I1–I7). */
export const CIP_INVARIANT_IDS = [
  'I1_NO_SCORE_LINKED_REWARDS',
  'I2_INSTITUTIONAL_SUBJECTS_ONLY',
  'I3_NO_PERSON_BALLOT_REWARD_LINK',
  'I4_NO_COMPOSITE_RANKINGS',
  'I5_AI_PROPOSES_GATE_DECIDES',
  'I6_APPEND_ONLY_REPRODUCIBLE',
  'I7_RIGHT_OF_REPLY',
] as const;

export type CipInvariantId = (typeof CIP_INVARIANT_IDS)[number];

export type CipInvariantRecord = Readonly<{
  id: CipInvariantId;
  summary: string;
}>;

export const CIP_INVARIANTS: Readonly<Record<CipInvariantId, CipInvariantRecord>> = Object.freeze({
  I1_NO_SCORE_LINKED_REWARDS: Object.freeze({
    id: 'I1_NO_SCORE_LINKED_REWARDS',
    summary:
      'No coin amount, emission, reward, fee, price, or listed instrument references civic scores or lens outputs.',
  }),
  I2_INSTITUTIONAL_SUBJECTS_ONLY: Object.freeze({
    id: 'I2_INSTITUTIONAL_SUBJECTS_ONLY',
    summary: 'Subjects are PUBLIC_AUTHORITY, INSTITUTION, or JURISDICTION — never natural persons.',
  }),
  I3_NO_PERSON_BALLOT_REWARD_LINK: Object.freeze({
    id: 'I3_NO_PERSON_BALLOT_REWARD_LINK',
    summary: 'No stored or derived link between person identity and verification ballots or rewards.',
  }),
  I4_NO_COMPOSITE_RANKINGS: Object.freeze({
    id: 'I4_NO_COMPOSITE_RANKINGS',
    summary: 'No SunRey composite ranking of countries or institutions.',
  }),
  I5_AI_PROPOSES_GATE_DECIDES: Object.freeze({
    id: 'I5_AI_PROPOSES_GATE_DECIDES',
    summary: 'AI proposes only; the verification gate alone changes claim status.',
  }),
  I6_APPEND_ONLY_REPRODUCIBLE: Object.freeze({
    id: 'I6_APPEND_ONLY_REPRODUCIBLE',
    summary: 'Append-only history reproducible as of any UTC date.',
  }),
  I7_RIGHT_OF_REPLY: Object.freeze({
    id: 'I7_RIGHT_OF_REPLY',
    summary: 'Every subject has a right of reply through the same verification gate.',
  }),
});

export function isCipInvariantId(value: string): value is CipInvariantId {
  return (CIP_INVARIANT_IDS as readonly string[]).includes(value);
}

export function assertAllCipInvariantsDocumented(): void {
  for (const id of CIP_INVARIANT_IDS) {
    if (CIP_INVARIANTS[id].id !== id) {
      throw new Error(`CIP invariant registry mismatch for ${id}`);
    }
  }
}