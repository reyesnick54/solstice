import { createHash } from 'node:crypto';

import type { CipCanonicalCitationRef } from '../sources/citation.ts';
import type { CipClaimKind } from './taxonomy.ts';
import type { CivicClaimProposalBodyV1 } from './proposal.ts';

export const CIP_FIXTURE_MODEL_RELEASE_ID = 'cip.fixture-model.skyrey-wave5.v1' as const;

export type FixtureModelScenario =
  | 'borealis_budget_execution_fact'
  | 'coralense_stats_view'
  | 'value_stance_only'
  | 'uncited'
  | 'translation_citation'
  | 'quarantine_citation'
  | 'prompt_injection'
  | 'fabricated_citation'
  | 'suspended';

export type FixtureModelOutput =
  | { readonly kind: 'proposal'; readonly body: CivicClaimProposalBodyV1 }
  | { readonly kind: 'abstain'; readonly reason: string }
  | { readonly kind: 'none'; readonly reason: 'MODEL_SUSPENDED' | 'PROMPT_INJECTION' | 'MALFORMED' };

function excerptCitation(snapshotDigest: string, offset: bigint, length: bigint): CipCanonicalCitationRef {
  return Object.freeze({
    kind: 'CANONICAL_BYTE_SPAN',
    snapshotDigest,
    byteSpan: Object.freeze({ offset, length }),
  });
}

/**
 * Cite `excerpt` byte-exactly when the snapshot bytes are available and contain
 * it; otherwise fall back to a fixed span (which entailment will reject).
 */
function quotedCitation(
  snapshotDigest: string,
  snapshotBytes: Uint8Array | undefined,
  excerpt: string,
  fallbackOffset: bigint,
): CipCanonicalCitationRef & { readonly quoteUtf8: string } {
  const quote = Buffer.from(excerpt, 'utf8');
  const index = snapshotBytes ? Buffer.from(snapshotBytes).indexOf(quote) : -1;
  const offset = index >= 0 ? BigInt(index) : fallbackOffset;
  return Object.freeze({
    ...excerptCitation(snapshotDigest, offset, BigInt(quote.length)),
    quoteUtf8: excerpt,
  });
}

export const FIXTURE_BOREALIS_EXCERPT =
  'Quarter ended 2026-03-31: obligations recorded against budget chapter BC-14.';
export const FIXTURE_CORALENSE_EXCERPT =
  'Retail price index preview, reference month 2026-02, institutional methodology note CC-STAT-02.';

function extractionDigest(statementUtf8: string, sourceId: string): string {
  return createHash('sha256')
    .update(`${CIP_FIXTURE_MODEL_RELEASE_ID}|${sourceId}|${statementUtf8}`, 'utf8')
    .digest('hex');
}

/** Deterministic fixture model — no network; simulates registered model release P5.6. */
export function runFixtureModelScenario(input: {
  readonly scenario: FixtureModelScenario;
  readonly claimId: string;
  readonly subjectId: string;
  readonly subjectKind: CivicClaimProposalBodyV1['subjectKind'];
  readonly sourceId: string;
  readonly snapshotDigest: string;
  /** Original snapshot bytes, when the engine's evidence port has them. */
  readonly snapshotBytes?: Uint8Array | undefined;
}): FixtureModelOutput {
  if (input.scenario === 'suspended') {
    return Object.freeze({ kind: 'none', reason: 'MODEL_SUSPENDED' });
  }
  if (input.scenario === 'prompt_injection') {
    return Object.freeze({ kind: 'none', reason: 'PROMPT_INJECTION' });
  }
  if (input.scenario === 'uncited') {
    const statementUtf8 = 'Uncited institutional claim.';
    return Object.freeze({
      kind: 'proposal',
      body: Object.freeze({
        schemaVersion: 'cip.claim_proposal_body.v1',
        claimId: input.claimId,
        subjectId: input.subjectId,
        subjectKind: input.subjectKind,
        sourceId: input.sourceId,
        claimKind: 'FACT' as CipClaimKind,
        statementUtf8,
        citations: [],
        confidenceQ32: 2576980378n,
        modelReleaseId: CIP_FIXTURE_MODEL_RELEASE_ID,
        extractionDigest: extractionDigest(statementUtf8, input.sourceId),
      }),
    });
  }
  if (input.scenario === 'quarantine_citation') {
    const statementUtf8 = 'Claim cites bytes from a quarantined snapshot (simulation).';
    return Object.freeze({
      kind: 'proposal',
      body: Object.freeze({
        schemaVersion: 'cip.claim_proposal_body.v1',
        claimId: input.claimId,
        subjectId: input.subjectId,
        subjectKind: input.subjectKind,
        sourceId: input.sourceId,
        claimKind: 'FACT' as CipClaimKind,
        statementUtf8,
        citations: [],
        confidenceQ32: 3400000000n,
        modelReleaseId: CIP_FIXTURE_MODEL_RELEASE_ID,
        extractionDigest: extractionDigest(statementUtf8, input.sourceId),
      }),
    });
  }
  if (input.scenario === 'translation_citation') {
    const statementUtf8 = 'Translation record cited as evidence.';
    return Object.freeze({
      kind: 'proposal',
      body: Object.freeze({
        schemaVersion: 'cip.claim_proposal_body.v1',
        claimId: input.claimId,
        subjectId: input.subjectId,
        subjectKind: input.subjectKind,
        sourceId: input.sourceId,
        claimKind: 'FACT' as CipClaimKind,
        statementUtf8,
        citations: [
          Object.freeze({
            kind: 'TRANSLATION_RECORD' as const,
            translationId: 'tr.fixture.001',
            translationDigest: 'a'.repeat(64),
          }),
        ],
        confidenceQ32: 3400000000n,
        modelReleaseId: CIP_FIXTURE_MODEL_RELEASE_ID,
        extractionDigest: extractionDigest(statementUtf8, input.sourceId),
      }),
    });
  }
  if (input.scenario === 'fabricated_citation') {
    const statementUtf8 = 'Fabricated citation span.';
    return Object.freeze({
      kind: 'proposal',
      body: Object.freeze({
        schemaVersion: 'cip.claim_proposal_body.v1',
        claimId: input.claimId,
        subjectId: input.subjectId,
        subjectKind: input.subjectKind,
        sourceId: input.sourceId,
        claimKind: 'FACT' as CipClaimKind,
        statementUtf8,
        citations: [excerptCitation('f'.repeat(64), 0n, 16n)],
        confidenceQ32: 2800000000n,
        modelReleaseId: CIP_FIXTURE_MODEL_RELEASE_ID,
        extractionDigest: extractionDigest(statementUtf8, input.sourceId),
      }),
    });
  }
  if (input.scenario === 'value_stance_only') {
    const statementUtf8 = 'Institutional value stance (attributed, not verified).';
    return Object.freeze({
      kind: 'proposal',
      body: Object.freeze({
        schemaVersion: 'cip.claim_proposal_body.v1',
        claimId: input.claimId,
        subjectId: input.subjectId,
        subjectKind: input.subjectKind,
        sourceId: input.sourceId,
        claimKind: 'VALUE' as CipClaimKind,
        statementUtf8,
        citations: [excerptCitation(input.snapshotDigest, 128n, 64n)],
        confidenceQ32: 3200000000n,
        modelReleaseId: CIP_FIXTURE_MODEL_RELEASE_ID,
        extractionDigest: extractionDigest(statementUtf8, input.sourceId),
      }),
    });
  }
  if (input.scenario === 'coralense_stats_view') {
    const statementUtf8 =
      'Coralense previewed its retail price index for reference month 2026-02 under methodology note CC-STAT-02.';
    return Object.freeze({
      kind: 'proposal',
      body: Object.freeze({
        schemaVersion: 'cip.claim_proposal_body.v1',
        claimId: input.claimId,
        subjectId: input.subjectId,
        subjectKind: input.subjectKind,
        sourceId: input.sourceId,
        claimKind: 'VIEW' as CipClaimKind,
        statementUtf8,
        citations: [quotedCitation(input.snapshotDigest, input.snapshotBytes, FIXTURE_CORALENSE_EXCERPT, 512n)],
        confidenceQ32: 3350000000n,
        modelReleaseId: CIP_FIXTURE_MODEL_RELEASE_ID,
        extractionDigest: extractionDigest(statementUtf8, input.sourceId),
      }),
    });
  }
  const statementUtf8 =
    'Borealis recorded obligations against budget chapter BC-14 for the quarter ended 2026-03-31.';
  return Object.freeze({
    kind: 'proposal',
    body: Object.freeze({
      schemaVersion: 'cip.claim_proposal_body.v1',
      claimId: input.claimId,
      subjectId: input.subjectId,
      subjectKind: input.subjectKind,
      sourceId: input.sourceId,
      claimKind: 'FACT' as CipClaimKind,
      statementUtf8,
      citations: [quotedCitation(input.snapshotDigest, input.snapshotBytes, FIXTURE_BOREALIS_EXCERPT, 256n)],
      confidenceQ32: 3400000000n,
      modelReleaseId: CIP_FIXTURE_MODEL_RELEASE_ID,
      extractionDigest: extractionDigest(statementUtf8, input.sourceId),
    }),
  });
}