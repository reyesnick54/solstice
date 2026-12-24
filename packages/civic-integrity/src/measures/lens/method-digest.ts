import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { digestMethodSources } from './spec.ts';

const here = dirname(fileURLToPath(import.meta.url));
const measuresRoot = join(here, '..');

/** Pinned estimator sources (sorted in digest). */
export const METHOD_DIGEST_SOURCE_PATHS = Object.freeze([
  'c2g.ts',
  'compute.ts',
  'math.ts',
  'math/kernel.ts',
  'math/q64.ts',
  'math/samplers.ts',
  'math/uopen.ts',
  'percentiles.ts',
  'compare.ts',
  'digest.ts',
] as const);

export function readMethodDigestSourceFiles(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rel of METHOD_DIGEST_SOURCE_PATHS) {
    const abs = join(measuresRoot, rel);
    const canonicalPath = `src/measures/${rel}`;
    out[canonicalPath] = readFileSync(abs, 'utf8');
  }
  return out;
}

export function currentMethodDigest(): string {
  return digestMethodSources(readMethodDigestSourceFiles());
}

export function loadPinnedMethodDigest(): string {
  const jsonPath = join(here, 'method-digests.json');
  const raw = JSON.parse(readFileSync(jsonPath, 'utf8')) as { readonly methodDigest: string };
  if (typeof raw.methodDigest !== 'string' || raw.methodDigest.length !== 64) {
    throw new TypeError('method-digests.json invalid');
  }
  return raw.methodDigest;
}