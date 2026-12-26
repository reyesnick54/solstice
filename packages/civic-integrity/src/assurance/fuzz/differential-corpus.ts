/**
 * Wave 11 / P11.2 — shared differential corpus for the civic verifiers.
 *
 * Deterministic mutations of the valid envelope and inclusion vectors in
 * `api/sunrey-civic-verifier-vectors-v1.json`. The expected outcome of each case is what the
 * TypeScript verifier returns; the browser verifier (`apps/explorer/civic-verify.js`, tested in
 * `tests/skyrey-fuzz.test.ts`) and the Rust SDK verifier
 * (`packages/sunrey-chain/rust/crates/sdk/tests/civic_differential_corpus.rs`) must agree on every case.
 */

import { SeededRng } from '@solstice/sunrey-chain/assurance';

import { verifyEnvelope, verifyInclusion } from '../../verifiers/index.ts';
import { loadCivicVerifierVectors } from './civic-fuzz.ts';

export const CIVIC_DIFFERENTIAL_CORPUS_REL = 'tests/assurance/corpus/skyrey/civic-verifier-differential-v1.json' as const;
export const CIVIC_DIFFERENTIAL_CORPUS_SEED = 1102;
export const CIVIC_DIFFERENTIAL_CORPUS_SIZE = 96;

export type CivicDifferentialEnvelopeCase = Readonly<{
  readonly kind: 'envelope';
  readonly caseId: string;
  readonly mutation: string;
  readonly envelope: unknown;
  readonly valid: boolean;
}>;

export type CivicDifferentialInclusionCase = Readonly<{
  readonly kind: 'inclusion';
  readonly caseId: string;
  readonly mutation: string;
  readonly leafDigest: string;
  readonly leafIndex: number;
  readonly leafCount: number;
  readonly siblings: readonly string[];
  readonly root: string;
  readonly valid: boolean;
}>;

export type CivicDifferentialCorpusV1 = Readonly<{
  readonly schema: 'sunrey.skyrey.civic_verifier_differential.v1';
  readonly seed: number;
  readonly cases: readonly (CivicDifferentialEnvelopeCase | CivicDifferentialInclusionCase)[];
}>;

function flipHex(rng: SeededRng, hex: string): string {
  const at = rng.int(0, hex.length - 1);
  const ch = hex[at] ?? '0';
  const next = ch === 'f' ? '0' : ch === '9' ? 'a' : String.fromCharCode(ch.charCodeAt(0) + 1);
  return hex.slice(0, at) + next + hex.slice(at + 1);
}

const ENVELOPE_FIELDS = ['data', 'dataState', 'networkState', 'asOf', 'mode', 'legalReviewState', 'labels', 'envelopeDigest', 'provenance'] as const;

function mutateEnvelope(rng: SeededRng, envelope: Record<string, unknown>): { mutation: string; value: unknown } {
  const clone = JSON.parse(JSON.stringify(envelope)) as Record<string, unknown>;
  const field = rng.pick(ENVELOPE_FIELDS);
  switch (field) {
    case 'data':
      clone.data = { ...(clone.data as Record<string, unknown>), injected: rng.int(0, 99) };
      break;
    case 'asOf':
      clone.asOf = rng.int(0, 1) === 0 ? '2026-06-30T12:00:00Z' : '2026-06-30T12:00:01.000Z';
      break;
    case 'labels':
      clone.labels = [...((clone.labels as string[]) ?? []), 'EXTRA_LABEL'];
      break;
    case 'envelopeDigest':
      clone.envelopeDigest = flipHex(rng, String(clone.envelopeDigest));
      break;
    case 'provenance':
      clone.provenance = { ...(clone.provenance as Record<string, unknown>), parameterSetVersions: ['p9'] };
      break;
    default:
      clone[field] = `${String(clone[field])}x`;
  }
  return { mutation: `field:${field}`, value: clone };
}

/** Builds the corpus; deterministic for a given seed and vector file. */
export function buildCivicVerifierDifferentialCorpus(
  seed = CIVIC_DIFFERENTIAL_CORPUS_SEED,
  size = CIVIC_DIFFERENTIAL_CORPUS_SIZE,
): CivicDifferentialCorpusV1 {
  const vectors = loadCivicVerifierVectors();
  const rng = new SeededRng(seed);
  const envelopes = vectors.envelopes.filter((row) => row.valid).map((row) => row.envelope);
  const inclusions = vectors.inclusion.filter((row) => row.valid);
  const cases: (CivicDifferentialEnvelopeCase | CivicDifferentialInclusionCase)[] = [];
  for (let i = 0; i < size; i += 1) {
    const caseId = `civic-diff-${String(i).padStart(3, '0')}`;
    if (i % 2 === 0) {
      const base = rng.pick(envelopes);
      const { mutation, value } = i % 8 === 0 ? { mutation: 'none', value: base } : mutateEnvelope(rng, base);
      cases.push(Object.freeze({ kind: 'envelope', caseId, mutation, envelope: value, valid: verifyEnvelope(value).ok }));
      continue;
    }
    const v = rng.pick(inclusions);
    let proof = { leafDigest: v.leafDigest, leafIndex: v.leafIndex, leafCount: v.leafCount, siblings: [...v.siblings], root: v.root };
    let mutation = 'none';
    if (i % 7 !== 1) {
      const which = rng.int(0, 4);
      if (which === 0) {
        proof = { ...proof, leafDigest: flipHex(rng, proof.leafDigest) };
        mutation = 'leafDigest';
      } else if (which === 1) {
        proof = { ...proof, root: flipHex(rng, proof.root) };
        mutation = 'root';
      } else if (which === 2) {
        proof = { ...proof, leafIndex: proof.leafIndex + 1 };
        mutation = 'leafIndex';
      } else if (which === 3 && proof.siblings.length > 0) {
        proof = { ...proof, siblings: proof.siblings.slice(1) };
        mutation = 'siblings:drop';
      } else {
        proof = { ...proof, siblings: [...proof.siblings, '0'.repeat(64)] };
        mutation = 'siblings:extra';
      }
    }
    const valid = verifyInclusion(
      { leafDigest: proof.leafDigest, leafIndex: proof.leafIndex, leafCount: proof.leafCount, siblings: proof.siblings },
      proof.root,
    ).ok;
    cases.push(Object.freeze({ kind: 'inclusion', caseId, mutation, ...proof, valid }));
  }
  return Object.freeze({ schema: 'sunrey.skyrey.civic_verifier_differential.v1', seed, cases: Object.freeze(cases) });
}

/** Serialized form written to the checked-in corpus file. */
export function serializeCivicVerifierDifferentialCorpus(corpus: CivicDifferentialCorpusV1): string {
  return `${JSON.stringify(corpus, null, 2)}\n`;
}
