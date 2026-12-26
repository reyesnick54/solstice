#!/usr/bin/env node
/** Regenerates the checked-in civic verifier differential corpus (Wave 11 / P11.2). */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { buildCivicVerifierDifferentialCorpus, serializeCivicVerifierDifferentialCorpus, CIVIC_DIFFERENTIAL_CORPUS_REL } =
  await import('../packages/civic-integrity/src/assurance/fuzz/differential-corpus.ts');

const target = join(ROOT, CIVIC_DIFFERENTIAL_CORPUS_REL);
mkdirSync(dirname(target), { recursive: true });
const corpus = buildCivicVerifierDifferentialCorpus();
writeFileSync(target, serializeCivicVerifierDifferentialCorpus(corpus));
const valid = corpus.cases.filter((c) => c.valid).length;
console.log(`wrote ${CIVIC_DIFFERENTIAL_CORPUS_REL}: ${corpus.cases.length} cases (${valid} valid)`);
