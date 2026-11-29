import type { ConflictOfInterestDisclosure, ScoredCommercialOffer } from './types.ts';

export function requireConflictDisclosure(input: {
  readonly disclosingAgentRef: string;
  readonly selectedOffer: ScoredCommercialOffer | null;
  readonly disclosure: ConflictOfInterestDisclosure | null;
  readonly affiliatedProviderRefs: readonly string[];
}): { readonly ok: boolean; readonly refusalCode: string | null } {
  if (!input.selectedOffer) {
    return Object.freeze({ ok: true, refusalCode: null });
  }
  const provider = input.selectedOffer.quote.providerAgentRef;
  const affiliated = input.affiliatedProviderRefs.includes(provider);
  if (!affiliated) {
    return Object.freeze({ ok: true, refusalCode: null });
  }
  if (!input.disclosure) {
    return Object.freeze({ ok: false, refusalCode: 'RELATED_PARTY_UNDISCLOSED' });
  }
  const disclosed =
    input.disclosure.disclosingAgentRef === input.disclosingAgentRef &&
    input.disclosure.relatedPartyRefs.includes(provider);
  return Object.freeze({
    ok: disclosed,
    refusalCode: disclosed ? null : 'RELATED_PARTY_DISCLOSURE_INCOMPLETE',
  });
}