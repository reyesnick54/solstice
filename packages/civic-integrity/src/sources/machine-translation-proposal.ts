import type { CipByteSpan } from './spans.ts';

/**
 * Non-authoritative machine translation request shape.
 * Callers submit this through `packages/ai-runtime` inference only (no direct model access from CIP).
 */
export type CivicMachineTranslationProposalV1 = Readonly<{
  readonly schemaVersion: 'cip.machine_translation_proposal.v1';
  readonly proposalId: string;
  readonly sourceSnapshotDigest: string;
  readonly sourceByteSpan: CipByteSpan;
  readonly targetLanguage: string;
  /** Digest of NFC-normalized source excerpt (sunrey/civic/extracted_text/v1). */
  readonly sourceTextDigest: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
}>;

export function createMachineTranslationProposal(
  input: Omit<CivicMachineTranslationProposalV1, 'schemaVersion' | 'legalReviewState'> & {
    readonly schemaVersion?: 'cip.machine_translation_proposal.v1';
    readonly legalReviewState?: 'RESEARCH_REQUIRED';
  },
): CivicMachineTranslationProposalV1 {
  return Object.freeze({
    schemaVersion: 'cip.machine_translation_proposal.v1',
    legalReviewState: 'RESEARCH_REQUIRED',
    ...input,
  });
}

export type CivicMachineTranslationProposalResultV1 = Readonly<{
  readonly schemaVersion: 'cip.machine_translation_proposal_result.v1';
  readonly proposalId: string;
  readonly translatedText: string;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly alignment: Readonly<{
    readonly translatedTextStart: bigint;
    readonly translatedTextLength: bigint;
    readonly sourceByteOffset: bigint;
    readonly sourceByteLength: bigint;
  }>;
}>;