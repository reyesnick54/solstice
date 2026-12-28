import { createHash } from 'node:crypto';

import type { ExactDecimal, Observation } from './types.ts';

const LEAF_DOMAIN = 'SUNREY/WORLD/OBS/v1\0';
const NODE_DOMAIN = 'SUNREY/WORLD/NODE/v1\0';

/** JSON with sorted keys and no whitespace. Numbers here are only small integers. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

function sha256(...parts: readonly (string | Buffer)[]): Buffer {
  const hash = createHash('sha256');
  for (const part of parts) hash.update(part);
  return hash.digest();
}

export function leafHash(canonical: string): Buffer {
  return sha256(LEAF_DOMAIN, canonical);
}

/** Identity of the reported content, ignoring when and how often we fetched it. */
export function contentDigest(observation: Observation): string {
  const { fetchedAt: _f, revision: _r, supersedes: _s, ...content } = observation;
  return sha256('SUNREY/WORLD/CONTENT/v1\0', canonicalJson(content)).toString('hex');
}

export type MerkleTree = { readonly root: string; readonly levels: readonly (readonly Buffer[])[] };

/** An unpaired node moves up unchanged; leaf and node hashes cannot collide. */
export function buildMerkleTree(leaves: readonly Buffer[]): MerkleTree {
  if (leaves.length === 0) throw new Error('a batch needs at least one observation');
  const levels: Buffer[][] = [[...leaves]];
  for (let level = levels[0]!; level.length > 1; level = levels.at(-1)!) {
    const next: Buffer[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i]!;
      const right = level[i + 1];
      next.push(right === undefined ? left : sha256(NODE_DOMAIN, left, right));
    }
    levels.push(next);
  }
  return Object.freeze({ root: levels.at(-1)![0]!.toString('hex'), levels });
}

export type ProofStep = { readonly side: 'left' | 'right'; readonly hash: string };

export function merkleProof(tree: MerkleTree, index: number): readonly ProofStep[] {
  const steps: ProofStep[] = [];
  let position = index;
  for (const level of tree.levels.slice(0, -1)) {
    const sibling = level[position ^ 1];
    if (sibling !== undefined) {
      steps.push({ side: position % 2 === 0 ? 'right' : 'left', hash: sibling.toString('hex') });
    }
    position = Math.floor(position / 2);
  }
  return Object.freeze(steps);
}

export function verifyProof(canonical: string, proof: readonly ProofStep[], root: string): boolean {
  let hash = leafHash(canonical);
  for (const step of proof) {
    const sibling = Buffer.from(step.hash, 'hex');
    if (sibling.length !== 32) return false;
    hash = step.side === 'left' ? sha256(NODE_DOMAIN, sibling, hash) : sha256(NODE_DOMAIN, hash, sibling);
  }
  return hash.toString('hex') === root;
}

/**
 * Parse JSON keeping every number as the exact text the publisher sent.
 * `1.10` stays "1.10"; nothing passes through a binary float.
 */
export function parseExactJson(text: string): unknown {
  const reviver = (_key: string, value: unknown, context?: { source?: string }): unknown =>
    typeof value === 'number' ? (context?.source ?? String(value)) : value;
  return JSON.parse(text, reviver as (key: string, value: unknown) => unknown) as unknown;
}

const DECIMAL = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d{1,3}))?$/;

export function toExactDecimal(raw: unknown): ExactDecimal | null {
  if (typeof raw !== 'string') return null;
  const match = DECIMAL.exec(raw.trim());
  if (match === null) return null;
  const [, sign = '', whole = '', fraction = '', exponent = '0'] = match;
  let digits = `${whole}${fraction}`;
  let scale = fraction.length - Number(exponent);
  if (scale < 0) {
    digits += '0'.repeat(-scale);
    scale = 0;
  }
  while (scale > 0 && digits.endsWith('0')) {
    digits = digits.slice(0, -1);
    scale -= 1;
  }
  const mantissa = digits.replace(/^0+(?=\d)/, '') || '0';
  if (mantissa.length > 38 || scale > 38) return null;
  return Object.freeze({ mantissa: mantissa === '0' ? '0' : `${sign}${mantissa}`, scale });
}
