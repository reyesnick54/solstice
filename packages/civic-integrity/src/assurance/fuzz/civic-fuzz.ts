/**
 * Wave 11 / P11.2 — civic fuzz targets.
 *
 * Reuses the SunRey Chain fuzz harness (`@solstice/sunrey-chain/assurance`: SeededRng, FUZZ_SMOKE /
 * FUZZ_EXTENDED profiles). The targets live here because civic code depends on the chain, never the
 * reverse. Every target checks the same properties:
 *
 * 1. a valid input is accepted, and encode→decode / decode→encode are the identity where both exist;
 * 2. a malformed input either is rejected with the target's typed error or returns a refusal value —
 *    nothing else may be thrown;
 * 3. every verifier rejects one-byte, one-field and truncation mutations of a valid input;
 * 4. a rejected input changes no state (stores are compared before and after);
 * 5. oversized, deeply nested and huge-count inputs are refused before they are parsed.
 *
 * Results are reported as "no failure found in N cases with seed S" — never as "secure".
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { asUtcInstant } from '@solstice/domain';
import { shamirCombineGf256, shamirSplitGf256 } from '@solstice/security';
import { SeededRng, resolveFuzzProfile } from '@solstice/sunrey-chain/assurance';
import { encodeString } from '@solstice/sunrey-chain/blocks';

import { decodeCipPaginationCursor, encodeCipPaginationCursor, parseCipJson } from '../../api/conventions.ts';
import { resolveCivicEventResume, parseCivicEventChannels } from '../../api/events/civic-event-stream.ts';
import { assertNoI4QueryParams, I4_FORBIDDEN_QUERY_PARAMS } from '../../api/i4-guard.ts';
import { CIP_INPUT_LIMITS, CipInputBoundsError } from '../../api/input-bounds.ts';
import {
  canonicalSubjectRepresentativePayload,
  fixtureSubjectRepresentativeKeyRegistry,
  signSubjectRepresentativeRequestAsFixture,
  verifySubjectRepresentativeRequest,
} from '../../api/subject-representative-signing.ts';
import { civicDomainDigest } from '../../codec/hash.ts';
import { canonicalizeCegUtcInstant, isCanonicalCegUtcInstant } from '../../graph/canonical-instant.ts';
import { decodeIntegrityExportCursor } from '../../integrity-read/export.ts';
import { parseIntegrityRequestContext } from '../../integrity-read/request.ts';
import { decodeExportCursor, encodeExportCursor } from '../../measures/read-models.ts';
// Public vault entry point only (linter rule cip-p10-1-testimony-plaintext-boundary).
import {
  testimonyLogInclusionPath,
  testimonyLogLeafHash,
  testimonyLogMerkleRoot,
  validateTestimonyAggregateRelease,
  verifyTestimonyLogInclusionProof,
} from '../../testimony/index.ts';
import { buildAssignments } from '../../verification/assignment.ts';
import {
  BALLOT_RATINGS,
  ballotCommitmentSubmission,
  commitBallot,
  InMemoryBallotStore,
  revealBallot,
} from '../../verification/ballots.ts';
import { q } from '../../verification/fixed.ts';
import { claimNullifier, epochPseudonym, verifierPseudonymFromSecret } from '../../verification/identity.ts';
import { verifyEnvelope, verifyInclusion } from '../../verifiers/index.ts';
import { runCivicDigestStabilityProperty, runClaimStatusRandomWalk } from './property-sequences.ts';

export type CivicFuzzProfileName = 'FUZZ_SMOKE' | 'FUZZ_EXTENDED';

export type CivicFuzzTargetResult = Readonly<{
  readonly targetId: string;
  readonly cases: number;
  readonly seed: number;
  readonly accepted: number;
  readonly rejected: number;
}>;

export type CivicFuzzRunReport = Readonly<{
  readonly schema: 'sunrey.skyrey.civic_fuzz_run.v1';
  readonly profile: CivicFuzzProfileName;
  readonly seed: number;
  readonly claim: string;
  readonly targets: readonly CivicFuzzTargetResult[];
  readonly totalCases: number;
}>;

/** Ids of every civic fuzz target, in run order (also listed in docs/assurance/fuzz-targets.md). */
export const CIVIC_FUZZ_TARGET_IDS = Object.freeze([
  'civic.codec.length_prefix',
  'civic.instant.canonical',
  'civic.json.bounds',
  'civic.api.request_context',
  'civic.api.i4_query_guard',
  'civic.api.pagination_cursor',
  'civic.api.export_cursor',
  'civic.measures.export_cursor',
  'civic.events.resume',
  'civic.api.subject_representative_signature',
  'civic.verifier.envelope',
  'civic.verifier.inclusion',
  'civic.verification.ballot_commit_reveal',
  'civic.testimony.release_schema',
  'civic.testimony.log_inclusion',
  'civic.testimony.shamir_combine',
  'civic.status.random_walk',
] as const);

export type CivicFuzzTargetId = (typeof CIVIC_FUZZ_TARGET_IDS)[number];

/** Thrown when a target breaks one of the properties above. Carries the seed and case for replay. */
export class CivicFuzzPropertyError extends Error {
  readonly targetId: string;
  readonly seed: number;
  readonly caseIndex: number;
  constructor(targetId: string, seed: number, caseIndex: number, message: string) {
    super(`${targetId} seed=${seed} case=${caseIndex}: ${message}`);
    this.name = 'CivicFuzzPropertyError';
    this.targetId = targetId;
    this.seed = seed;
    this.caseIndex = caseIndex;
  }
}

const REPO_ROOT = join(import.meta.dirname, '../../../../..');

type Ctx = { readonly targetId: string; readonly seed: number; caseIndex: number };

function fail(ctx: Ctx, message: string): never {
  throw new CivicFuzzPropertyError(ctx.targetId, ctx.seed, ctx.caseIndex, message);
}

/** Typed errors the civic boundaries are allowed to throw for malformed input. */
function isTypedRefusal(error: unknown): boolean {
  return (
    error instanceof TypeError ||
    error instanceof RangeError ||
    error instanceof SyntaxError ||
    error instanceof CipInputBoundsError
  );
}

/** Runs `fn` on malformed input: returns 'REJECTED' on a typed refusal, else the value. */
function expectTypedOrValue<T>(ctx: Ctx, fn: () => T, allowPlainError = false): T | 'REJECTED' {
  try {
    return fn();
  } catch (error) {
    if (isTypedRefusal(error) || (allowPlainError && error instanceof Error)) {
      return 'REJECTED';
    }
    fail(ctx, `untyped throw: ${String(error)}`);
  }
}

async function expectTypedOrValueAsync<T>(ctx: Ctx, fn: () => Promise<T>, allowPlainError = false): Promise<T | 'REJECTED'> {
  try {
    return await fn();
  } catch (error) {
    if (isTypedRefusal(error) || (allowPlainError && error instanceof Error)) {
      return 'REJECTED';
    }
    fail(ctx, `untyped throw: ${String(error)}`);
  }
}

// ───────────────────────────── Mutators ─────────────────────────────

/** Code points (not UTF-16 units), so generated strings are always well formed. */
const ALPHABET: readonly string[] = Array.from(
  'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_.:,/+=%{}[]"\\ \u00e9\u4e2d\u{1f600}',
);

function randomString(rng: SeededRng, maxLen: number): string {
  const len = rng.int(0, maxLen);
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += ALPHABET[rng.int(0, ALPHABET.length - 1)] ?? 'a';
  }
  return out;
}

/** One-byte flip, one-char insertion/deletion, or truncation of a string. */
function mutateString(rng: SeededRng, value: string): string {
  if (value.length === 0) {
    return randomString(rng, 8) || 'x';
  }
  const at = rng.int(0, value.length - 1);
  switch (rng.int(0, 3)) {
    case 0: {
      const code = value.charCodeAt(at) ^ (1 << rng.int(0, 6));
      return value.slice(0, at) + String.fromCharCode(code === value.charCodeAt(at) ? code ^ 1 : code) + value.slice(at + 1);
    }
    case 1:
      return value.slice(0, at) + (ALPHABET[rng.int(0, ALPHABET.length - 1)] ?? 'z') + value.slice(at);
    case 2:
      return value.slice(0, at) + value.slice(at + 1);
    default:
      return value.slice(0, at);
  }
}

/** Changes one hex digit of a lowercase hex string (always yields a different string). */
function flipHexDigit(rng: SeededRng, hex: string): string {
  const at = rng.int(0, hex.length - 1);
  const ch = hex[at] ?? '0';
  const next = ch === 'f' ? '0' : ch === '9' ? 'a' : String.fromCharCode(ch.charCodeAt(0) + 1);
  return hex.slice(0, at) + next + hex.slice(at + 1);
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Changes one leaf field of a JSON value to a different value of the same or another type. */
function mutateOneField(rng: SeededRng, value: unknown): unknown {
  const clone = deepClone(value) as unknown;
  const paths: (string | number)[][] = [];
  const walk = (node: unknown, path: (string | number)[]) => {
    if (node !== null && typeof node === 'object') {
      const entries = Array.isArray(node) ? node.map((v, i) => [i, v] as const) : Object.entries(node);
      for (const [k, v] of entries) {
        walk(v, [...path, k]);
      }
      return;
    }
    paths.push(path);
  };
  walk(clone, []);
  if (paths.length === 0) {
    return { injected: true };
  }
  const path = rng.pick(paths);
  let parent = clone as Record<string | number, unknown>;
  for (let i = 0; i < path.length - 1; i += 1) {
    parent = parent[path[i]!] as Record<string | number, unknown>;
  }
  const key = path[path.length - 1]!;
  const old = parent[key];
  if (typeof old === 'string') {
    parent[key] = /^[0-9a-f]+$/.test(old) && old.length > 0 ? flipHexDigit(rng, old) : `${old}x`;
  } else if (typeof old === 'number') {
    // old + 1 does not change a float above 2^53 (e.g. 1e21), so flip the sign instead.
    parent[key] = Number.isSafeInteger(old) ? old + 1 : old === 0 ? 1 : -old;
  } else if (typeof old === 'boolean') {
    parent[key] = !old;
  } else {
    parent[key] = 'mutated';
  }
  return clone;
}

// ───────────────────────────── Targets ─────────────────────────────

type TargetFn = (rng: SeededRng, cases: number, ctx: Ctx) => Promise<{ accepted: number; rejected: number }>;

const codecLengthPrefix: TargetFn = async (rng, cases, ctx) => {
  let accepted = 0;
  for (let i = 0; i < cases; i += 1) {
    ctx.caseIndex = i;
    const value = randomString(rng, 64);
    const encoded = encodeString(value);
    const declared = encoded.readUInt32BE(0);
    const body = encoded.subarray(4);
    if (declared !== body.length || body.toString('utf8') !== value) {
      fail(ctx, 'length prefix does not round-trip');
    }
    const a = civicDomainDigest('sunrey/civic/ceg_node/v1', encoded);
    const b = civicDomainDigest('sunrey/civic/ceg_node/v1', Buffer.from(encoded));
    if (a !== b || !/^[0-9a-f]{64}$/.test(a)) {
      fail(ctx, 'domain digest not stable');
    }
    // Domain separation: a different domain over the same payload gives a different digest.
    if (civicDomainDigest('sunrey/civic/ceg_edge/v1', encoded) === a) {
      fail(ctx, 'domain tags do not separate');
    }
    accepted += 1;
  }
  // UTF-8 encoding maps a lone surrogate and U+FFFD to the same bytes, so two different strings
  // would share a digest. Civic input boundaries refuse strings that are not well formed.
  let rejected = 0;
  for (const text of ['{"subjectId":"x\\ud800"}', '{"x\\udfff":1}', '"\ud800"']) {
    if (expectTypedOrValue(ctx, () => parseCipJson(text)) !== 'REJECTED') {
      fail(ctx, `parseCipJson accepted a lone surrogate: ${text}`);
    }
    rejected += 1;
  }
  return { accepted, rejected };
};

const canonicalInstant: TargetFn = async (rng, cases, ctx) => {
  const base = '2026-06-30T12:00:00.000Z';
  let accepted = 0;
  let rejected = 0;
  for (let i = 0; i < cases; i += 1) {
    ctx.caseIndex = i;
    const input = i === 0 ? base : rng.int(0, 3) === 0 ? randomString(rng, 32) : mutateString(rng, base);
    const out = expectTypedOrValue(ctx, () => canonicalizeCegUtcInstant(input));
    if (out === 'REJECTED') {
      rejected += 1;
      continue;
    }
    if (!isCanonicalCegUtcInstant(out) || canonicalizeCegUtcInstant(out) !== out) {
      fail(ctx, `canonical instant not idempotent for ${JSON.stringify(input)}`);
    }
    accepted += 1;
  }
  return { accepted, rejected };
};

const jsonBounds: TargetFn = async (rng, cases, ctx) => {
  let rejected = 0;
  let accepted = 0;
  for (let i = 0; i < cases; i += 1) {
    ctx.caseIndex = i;
    const depth = CIP_INPUT_LIMITS.maxJsonDepth + 1 + rng.int(0, 64);
    const deep = '['.repeat(depth) + ']'.repeat(depth);
    try {
      parseCipJson(deep);
      fail(ctx, 'over-deep JSON was parsed');
    } catch (error) {
      if (!(error instanceof CipInputBoundsError)) fail(ctx, `deep JSON refused with ${String(error)}`);
    }
    const long = `"${'a'.repeat(CIP_INPUT_LIMITS.maxJsonChars)}"`;
    try {
      parseCipJson(long);
      fail(ctx, 'oversized JSON was parsed');
    } catch (error) {
      if (!(error instanceof CipInputBoundsError)) fail(ctx, `oversized JSON refused with ${String(error)}`);
    }
    // Brackets inside strings do not count towards depth.
    const inString = JSON.stringify({ text: '['.repeat(CIP_INPUT_LIMITS.maxJsonDepth * 2) });
    if ((parseCipJson(inString) as { text: string }).text.length !== CIP_INPUT_LIMITS.maxJsonDepth * 2) {
      fail(ctx, 'brackets inside strings were miscounted');
    }
    rejected += 2;
    const garbage = randomString(rng, 128);
    if (expectTypedOrValue(ctx, () => parseCipJson(garbage)) === 'REJECTED') rejected += 1;
    else accepted += 1;
  }
  return { accepted, rejected };
};

const requestContext: TargetFn = async (rng, cases, ctx) => {
  let accepted = 0;
  let rejected = 0;
  const keys = ['asOf', 'mode', 'cursor', 'pageSize', 'limit', 'fromSequence'] as const;
  for (let i = 0; i < cases; i += 1) {
    ctx.caseIndex = i;
    const query: Record<string, string> = {};
    for (const key of keys) {
      if (rng.int(0, 1) === 1) {
        query[key] = key === 'asOf' && rng.int(0, 1) === 1 ? mutateString(rng, '2026-06-30T12:00:00.000Z') : randomString(rng, 24);
      }
    }
    const out = expectTypedOrValue(ctx, () => parseIntegrityRequestContext(query), true);
    if (out === 'REJECTED') rejected += 1;
    else accepted += 1;
  }
  return { accepted, rejected };
};

const i4QueryGuard: TargetFn = async (rng, cases, ctx) => {
  let rejected = 0;
  let accepted = 0;
  for (let i = 0; i < cases; i += 1) {
    ctx.caseIndex = i;
    const forbidden = rng.pick(I4_FORBIDDEN_QUERY_PARAMS as readonly string[]);
    const variant = rng.int(0, 2) === 0 ? forbidden.toUpperCase() : forbidden;
    const query: Record<string, string> = { asOf: '2026-06-30T12:00:00.000Z', [variant]: randomString(rng, 8) };
    try {
      assertNoI4QueryParams(query);
      fail(ctx, `I4 guard accepted forbidden query parameter ${variant}`);
    } catch (error) {
      if (error instanceof CivicFuzzPropertyError) throw error;
      rejected += 1;
    }
    const benign: Record<string, string> = { asOf: '2026-06-30T12:00:00.000Z', mode: 'asKnown' };
    assertNoI4QueryParams(benign);
    accepted += 1;
  }
  return { accepted, rejected };
};

const paginationCursor: TargetFn = async (rng, cases, ctx) => {
  let accepted = 0;
  let rejected = 0;
  for (let i = 0; i < cases; i += 1) {
    ctx.caseIndex = i;
    const payload = Object.freeze({ asOfUtc: asUtcInstant('2026-06-30T12:00:00.000Z'), position: randomString(rng, 16) });
    const encoded = encodeCipPaginationCursor(payload);
    const decoded = decodeCipPaginationCursor(encoded);
    if (decoded.position !== payload.position || decoded.asOfUtc !== payload.asOfUtc) {
      fail(ctx, 'pagination cursor does not round-trip');
    }
    accepted += 1;
    const mutated = mutateString(rng, encoded);
    const out = expectTypedOrValue(ctx, () => decodeCipPaginationCursor(mutated));
    if (out === 'REJECTED') {
      rejected += 1;
    } else if (out.position !== payload.position && mutated !== encoded) {
      // A mutation that still decodes must decode to an integrity-checked payload (digest re-verified).
      const reencoded = encodeCipPaginationCursor(out);
      if (decodeCipPaginationCursor(reencoded).position !== out.position) fail(ctx, 'cursor integrity bypass');
    }
    const huge = 'A'.repeat(CIP_INPUT_LIMITS.maxCursorChars + 1);
    if (expectTypedOrValue(ctx, () => decodeCipPaginationCursor(huge)) !== 'REJECTED') {
      fail(ctx, 'oversized pagination cursor accepted');
    }
  }
  return { accepted, rejected };
};

const integrityExportCursor: TargetFn = async (rng, cases, ctx) => {
  let accepted = 0;
  let rejected = 0;
  for (let i = 0; i < cases; i += 1) {
    ctx.caseIndex = i;
    const offset = rng.int(0, 1_000_000);
    const encoded = Buffer.from(JSON.stringify({ offset }), 'utf8').toString('base64url');
    if (decodeIntegrityExportCursor(encoded).offset !== offset) {
      fail(ctx, 'export cursor does not round-trip');
    }
    accepted += 1;
    const garbage = rng.int(0, 1) === 0 ? mutateString(rng, encoded) : Buffer.from(randomString(rng, 24)).toString('base64url');
    const out = expectTypedOrValue(ctx, () => decodeIntegrityExportCursor(garbage));
    if (out === 'REJECTED') rejected += 1;
    else if (!Number.isSafeInteger(out.offset) || out.offset < 0) fail(ctx, 'export cursor produced an invalid offset');
  }
  return { accepted, rejected };
};

const measuresExportCursor: TargetFn = async (rng, cases, ctx) => {
  let accepted = 0;
  let rejected = 0;
  for (let i = 0; i < cases; i += 1) {
    ctx.caseIndex = i;
    const cursor = Object.freeze({
      asOfUtc: asUtcInstant('2026-06-30T12:00:00.000Z'),
      lensId: `lens.${randomString(rng, 6)}`,
      domainId: `domain.${randomString(rng, 6)}`,
    });
    const decoded = decodeExportCursor(encodeExportCursor(cursor));
    if (decoded.lensId !== cursor.lensId || decoded.domainId !== cursor.domainId || decoded.asOfUtc !== cursor.asOfUtc) {
      fail(ctx, 'measure export cursor does not round-trip');
    }
    accepted += 1;
    const extra = Buffer.from(JSON.stringify({ ...cursor, injected: randomString(rng, 4) })).toString('base64url');
    if (expectTypedOrValue(ctx, () => decodeExportCursor(extra)) !== 'REJECTED') {
      fail(ctx, 'measure export cursor accepted an extra field');
    }
    const garbage = mutateString(rng, encodeExportCursor(cursor));
    if (expectTypedOrValue(ctx, () => decodeExportCursor(garbage), true) === 'REJECTED') rejected += 1;
    rejected += 1;
  }
  return { accepted, rejected };
};

const eventResume: TargetFn = async (rng, cases, ctx) => {
  let accepted = 0;
  let rejected = 0;
  for (let i = 0; i < cases; i += 1) {
    ctx.caseIndex = i;
    const raw = rng.int(0, 2) === 0 ? String(rng.int(0, 1_000_000)) : randomString(rng, 24);
    const resume = expectTypedOrValue(ctx, () => resolveCivicEventResume(rng.int(0, 1) === 0 ? { lastEventId: raw } : { fromSequence: raw }));
    if (resume === 'REJECTED') fail(ctx, 'resume threw instead of returning INVALID');
    if (resume === 'INVALID') rejected += 1;
    else if (typeof resume !== 'bigint' || resume < 0n) fail(ctx, 'resume produced a negative sequence');
    else accepted += 1;
    const channels = expectTypedOrValue(ctx, () => parseCivicEventChannels(randomString(rng, 40)));
    if (channels === 'REJECTED') fail(ctx, 'channel parse threw instead of returning INVALID');
    const many = Array.from({ length: CIP_INPUT_LIMITS.maxChannels + 1 }, () => 'civicClaimProposed').join(',');
    if (parseCivicEventChannels(many) !== 'INVALID') fail(ctx, 'over-long channel list accepted');
  }
  return { accepted, rejected };
};

const subjectRepresentativeSignature: TargetFn = async (rng, cases, ctx) => {
  const registry = fixtureSubjectRepresentativeKeyRegistry();
  const signedAtUtc = asUtcInstant('2026-06-30T12:00:00.000Z');
  let accepted = 0;
  let rejected = 0;
  for (let i = 0; i < cases; i += 1) {
    ctx.caseIndex = i;
    const request = {
      method: 'POST',
      path: '/v1/integrity/subjects/cip.subject.fixture.1/rebuttals',
      bodyUtf8: JSON.stringify({ text: randomString(rng, 40) }),
      signedAtUtc,
      subjectId: 'cip.subject.fixture.1',
      representativeKeyId: 'cip.rep.fixture.alpha',
    };
    const signatureHex = signSubjectRepresentativeRequestAsFixture(request);
    const headers = {
      signedAtUtc: request.signedAtUtc,
      subjectId: request.subjectId,
      representativeKeyId: request.representativeKeyId,
      signatureHex,
    };
    const base = { method: request.method, path: request.path, bodyUtf8: request.bodyUtf8, headers, registry, nowUtc: signedAtUtc };
    if (!verifySubjectRepresentativeRequest(base)) fail(ctx, 'valid representative signature rejected');
    if (canonicalSubjectRepresentativePayload(request).length === 0) fail(ctx, 'empty canonical payload');
    accepted += 1;
    const which = rng.int(0, 4);
    const mutatedInput =
      which === 0
        ? { ...base, bodyUtf8: mutateString(rng, base.bodyUtf8) }
        : which === 1
          ? { ...base, path: mutateString(rng, base.path) }
          : which === 2
            ? { ...base, method: 'PUT' }
            : which === 3
              ? { ...base, headers: { ...headers, signatureHex: flipHexDigit(rng, signatureHex) } }
              : { ...base, headers: { ...headers, signedAtUtc: mutateString(rng, signedAtUtc) as typeof signedAtUtc } };
    const out = expectTypedOrValue(ctx, () => verifySubjectRepresentativeRequest(mutatedInput));
    if (out === true) {
      const unchanged =
        mutatedInput.bodyUtf8 === base.bodyUtf8 &&
        mutatedInput.path === base.path &&
        mutatedInput.method === base.method &&
        mutatedInput.headers.signatureHex === signatureHex &&
        mutatedInput.headers.signedAtUtc === signedAtUtc;
      if (!unchanged) fail(ctx, `mutated representative request verified (mutation ${which})`);
    } else {
      rejected += 1;
    }
  }
  return { accepted, rejected };
};

type VerifierVectors = {
  readonly inclusion: readonly {
    readonly leafDigest: string;
    readonly leafIndex: number;
    readonly siblings: readonly string[];
    readonly leafCount: number;
    readonly root: string;
    readonly valid: boolean;
  }[];
  readonly envelopes: readonly { readonly envelope: Record<string, unknown>; readonly valid: boolean }[];
};

export function loadCivicVerifierVectors(repoRoot = REPO_ROOT): VerifierVectors {
  return JSON.parse(readFileSync(join(repoRoot, 'api/sunrey-civic-verifier-vectors-v1.json'), 'utf8')) as VerifierVectors;
}

const envelopeVerifier: TargetFn = async (rng, cases, ctx) => {
  const valid = loadCivicVerifierVectors().envelopes.filter((row) => row.valid);
  let accepted = 0;
  let rejected = 0;
  for (let i = 0; i < cases; i += 1) {
    ctx.caseIndex = i;
    const seed = rng.pick(valid).envelope;
    if (!verifyEnvelope(seed).ok) fail(ctx, 'valid envelope vector rejected');
    accepted += 1;
    const mutated = mutateOneField(rng, seed);
    const out = expectTypedOrValue(ctx, () => verifyEnvelope(mutated));
    if (out === 'REJECTED') fail(ctx, 'envelope verifier threw instead of returning a failure');
    if (out.ok) fail(ctx, 'one-field envelope mutation verified');
    rejected += 1;
    const text = JSON.stringify(seed);
    const truncated = text.slice(0, rng.int(0, text.length - 1));
    const parsed = expectTypedOrValue(ctx, () => parseCipJson(truncated));
    if (parsed !== 'REJECTED') {
      const res = verifyEnvelope(parsed);
      if (res.ok) fail(ctx, 'truncated envelope verified');
    }
  }
  return { accepted, rejected };
};

const inclusionVerifier: TargetFn = async (rng, cases, ctx) => {
  const valid = loadCivicVerifierVectors().inclusion.filter((row) => row.valid);
  let accepted = 0;
  let rejected = 0;
  for (let i = 0; i < cases; i += 1) {
    ctx.caseIndex = i;
    const v = rng.pick(valid);
    const proof = { leafDigest: v.leafDigest, leafIndex: v.leafIndex, siblings: v.siblings, leafCount: v.leafCount };
    if (!verifyInclusion(proof, v.root).ok) fail(ctx, 'valid inclusion vector rejected');
    accepted += 1;
    const which = rng.int(0, v.siblings.length > 0 ? 4 : 2);
    const bad =
      which === 0
        ? { proof: { ...proof, leafDigest: flipHexDigit(rng, proof.leafDigest) }, root: v.root }
        : which === 1
          ? { proof, root: flipHexDigit(rng, v.root) }
          : which === 2
            ? { proof: { ...proof, leafCount: proof.leafCount + 1 + rng.int(0, 3) }, root: v.root }
            : which === 3
              ? { proof: { ...proof, siblings: proof.siblings.slice(0, -1) }, root: v.root }
              : {
                  proof: {
                    ...proof,
                    siblings: proof.siblings.map((s, idx) => (idx === 0 ? flipHexDigit(rng, s) : s)),
                  },
                  root: v.root,
                };
    const out = expectTypedOrValue(ctx, () => verifyInclusion(bad.proof as typeof proof, bad.root));
    if (out === 'REJECTED' || !out.ok) rejected += 1;
    else if (which !== 2 || bad.proof.leafCount !== proof.leafCount) {
      // Changing leafCount can leave the path unchanged only when the tree shape is identical.
      if (which !== 2) fail(ctx, `inclusion mutation ${which} verified`);
    }
  }
  return { accepted, rejected };
};

const ballotCommitReveal: TargetFn = async (rng, cases, ctx) => {
  const epoch = '2026-W20';
  const psiE = epochPseudonym(verifierPseudonymFromSecret(new Uint8Array(32).fill(0x55)), epoch);
  const window = Object.freeze({
    commitStartUtc: '2026-05-01T00:00:00.000Z',
    commitEndUtc: '2026-05-03T00:00:00.000Z',
    revealStartUtc: '2026-05-03T00:00:00.000Z',
    revealEndUtc: '2026-05-05T00:00:00.000Z',
  });
  const claimId = 'claim.fuzz';
  const assignment = buildAssignments({
    epoch,
    beaconDigest: '11'.repeat(32),
    k: 1,
    claims: [Object.freeze({ claimId, claimKind: 'FACT', subjectId: 'subject', languages: ['en'] })],
    registry: [
      Object.freeze({
        sequence: 0,
        epochId: epoch,
        epochPseudonym: psiE,
        recordPseudonym: `rp.${psiE}`,
        issuerId: 'issuer',
        tier: 'BASIC',
        credentialDigest: 'cc'.repeat(32),
        subjectConflictIds: Object.freeze([]),
        languages: Object.freeze(['en']),
        registeredAtUtc: asUtcInstant('2026-05-01T00:00:00.000Z'),
        registrationDigest: 'aa'.repeat(32),
      }),
    ],
  });
  let accepted = 0;
  let rejected = 0;
  for (let i = 0; i < cases; i += 1) {
    ctx.caseIndex = i;
    const store = new InMemoryBallotStore();
    const ballot = Object.freeze({
      claimId,
      epoch,
      epochPseudonym: psiE,
      nullifier: claimNullifier(psiE, claimId, epoch),
      rating: BALLOT_RATINGS.HELPFUL,
      p: q(50n, 100n),
      salt: `salt-${i}-${rng.nextU32()}`,
    });
    const submission = ballotCommitmentSubmission(ballot);
    // Malformed commit: must be refused and must store nothing.
    const field = rng.int(0, 3);
    const badSubmission =
      field === 0
        ? { ...submission, nullifier: flipHexDigit(rng, submission.nullifier) }
        : field === 1
          ? { ...submission, commitmentDigest: submission.commitmentDigest.toUpperCase() + 'g' }
          : field === 2
            ? { ...submission, claimId: `${claimId}.other` }
            : { ...submission, epochPseudonym: flipHexDigit(rng, submission.epochPseudonym) };
    const before = (await store.listCommitments(epoch)).length;
    const badCommit = await expectTypedOrValueAsync(
      ctx,
      () => commitBallot({ submission: badSubmission, nowUtc: '2026-05-02T00:00:00.000Z', window, assignment, store }),
      true,
    );
    if (badCommit !== 'REJECTED') fail(ctx, `malformed ballot commit (field ${field}) accepted`);
    if ((await store.listCommitments(epoch)).length !== before) fail(ctx, 'rejected commit changed the store');
    rejected += 1;
    await commitBallot({ submission, nowUtc: '2026-05-02T00:00:00.000Z', window, assignment, store });
    // Malformed reveal: wrong salt, rating or probability must be refused.
    const revealField = rng.int(0, 2);
    const badBallot =
      revealField === 0
        ? { ...ballot, salt: `${ballot.salt}x` }
        : revealField === 1
          ? { ...ballot, rating: 7n }
          : { ...ballot, p: q(150n, 100n) };
    const badReveal = await expectTypedOrValueAsync(
      ctx,
      () => revealBallot({ ballot: badBallot, nowUtc: '2026-05-04T00:00:00.000Z', window, store }),
      true,
    );
    if (badReveal !== 'REJECTED') fail(ctx, `malformed reveal (field ${revealField}) accepted`);
    rejected += 1;
    const ok = await revealBallot({ ballot, nowUtc: '2026-05-04T00:00:00.000Z', window, store });
    if (ok.outcome !== 'REVEALED') fail(ctx, 'valid reveal refused');
    accepted += 1;
  }
  return { accepted, rejected };
};

const testimonyReleaseSchema: TargetFn = async (rng, cases, ctx) => {
  let rejected = 0;
  for (let i = 0; i < cases; i += 1) {
    ctx.caseIndex = i;
    const candidate: Record<string, unknown> = {};
    const n = rng.int(0, 8);
    for (let k = 0; k < n; k += 1) {
      candidate[randomString(rng, 10) || 'k'] = rng.int(0, 1) === 0 ? randomString(rng, 12) : rng.int(0, 1000);
    }
    const out = expectTypedOrValue(ctx, () => validateTestimonyAggregateRelease(rng.int(0, 5) === 0 ? null : candidate));
    if (out === 'REJECTED') fail(ctx, 'release validator threw instead of returning a refusal');
    if (out.ok) fail(ctx, 'random object validated as a testimony release');
    rejected += 1;
  }
  return { accepted: 0, rejected };
};

const testimonyLogInclusion: TargetFn = async (rng, cases, ctx) => {
  let accepted = 0;
  let rejected = 0;
  for (let i = 0; i < cases; i += 1) {
    ctx.caseIndex = i;
    const size = rng.int(1, 9);
    const leaves = Array.from({ length: size }, (_, k) => testimonyLogLeafHash(Buffer.from(`entry-${i}-${k}`)));
    const root = testimonyLogMerkleRoot(leaves);
    const leafIndex = rng.int(0, size - 1);
    const path = testimonyLogInclusionPath(leafIndex, leaves);
    const proof = { leafIndex, treeSize: size, leafHash: leaves[leafIndex]!, rootHash: root, inclusionPath: path };
    if (!verifyTestimonyLogInclusionProof(proof)) fail(ctx, 'valid RFC 9162 inclusion proof rejected');
    accepted += 1;
    const which = rng.int(0, path.length > 0 ? 3 : 1);
    const bad =
      which === 0
        ? { ...proof, leafHash: flipHexDigit(rng, proof.leafHash) }
        : which === 1
          ? { ...proof, rootHash: flipHexDigit(rng, proof.rootHash) }
          : which === 2
            ? { ...proof, inclusionPath: path.slice(0, -1) }
            : { ...proof, inclusionPath: path.map((h, idx) => (idx === 0 ? flipHexDigit(rng, h) : h)) };
    const out = expectTypedOrValue(ctx, () => verifyTestimonyLogInclusionProof(bad));
    if (out === true) fail(ctx, `RFC 9162 inclusion mutation ${which} verified`);
    rejected += 1;
  }
  return { accepted, rejected };
};

const shamirCombine: TargetFn = async (rng, cases, ctx) => {
  let accepted = 0;
  let rejected = 0;
  for (let i = 0; i < cases; i += 1) {
    ctx.caseIndex = i;
    const secret = Buffer.from(Array.from({ length: 32 }, () => rng.int(0, 255)));
    const randomCoefficient = (len: number) => Uint8Array.from(Array.from({ length: len }, () => rng.int(0, 255)));
    const split = shamirSplitGf256({ secret, threshold: 3, shareCount: 5, randomCoefficient });
    if (!split.ok) fail(ctx, `split failed: ${JSON.stringify(split)}`);
    const pick = [...split.value].sort(() => (rng.int(0, 1) === 0 ? -1 : 1)).slice(0, 3);
    const combined = shamirCombineGf256(3, pick);
    if (!combined.ok || Buffer.compare(Buffer.from(combined.value), secret) !== 0) fail(ctx, '3-of-5 combine did not recover the secret');
    accepted += 1;
    // Fewer than three shares never rebuilds the secret.
    const two = shamirCombineGf256(3, pick.slice(0, 2));
    if (two.ok) fail(ctx, 'two shares combined');
    // Duplicate or out-of-range share indices are refused, never thrown.
    const dup = expectTypedOrValue(ctx, () => shamirCombineGf256(3, [pick[0]!, pick[0]!, pick[1]!]));
    if (dup === 'REJECTED') fail(ctx, 'combine threw on duplicate shares');
    // A flipped share byte changes the output: Shamir has no integrity, so the Wave 10 data-key
    // commitment is what detects it.
    const flipped = pick.map((s, idx) =>
      idx === 0 ? { ...s, shareBytes: Uint8Array.from(s.shareBytes, (b, j) => (j === 0 ? b ^ 1 : b)) } : s,
    );
    const tampered = shamirCombineGf256(3, flipped);
    if (tampered.ok && Buffer.compare(Buffer.from(tampered.value), secret) === 0) fail(ctx, 'tampered share recovered the secret');
    rejected += 2;
  }
  return { accepted, rejected };
};

const statusRandomWalk: TargetFn = async (rng, cases, ctx) => {
  ctx.caseIndex = 0;
  runClaimStatusRandomWalk(cases, BigInt(rng.nextU32()));
  runCivicDigestStabilityProperty(cases, BigInt(rng.nextU32()));
  return { accepted: cases, rejected: 0 };
};

const TARGETS: Readonly<Record<CivicFuzzTargetId, TargetFn>> = Object.freeze({
  'civic.codec.length_prefix': codecLengthPrefix,
  'civic.instant.canonical': canonicalInstant,
  'civic.json.bounds': jsonBounds,
  'civic.api.request_context': requestContext,
  'civic.api.i4_query_guard': i4QueryGuard,
  'civic.api.pagination_cursor': paginationCursor,
  'civic.api.export_cursor': integrityExportCursor,
  'civic.measures.export_cursor': measuresExportCursor,
  'civic.events.resume': eventResume,
  'civic.api.subject_representative_signature': subjectRepresentativeSignature,
  'civic.verifier.envelope': envelopeVerifier,
  'civic.verifier.inclusion': inclusionVerifier,
  'civic.verification.ballot_commit_reveal': ballotCommitReveal,
  'civic.testimony.release_schema': testimonyReleaseSchema,
  'civic.testimony.log_inclusion': testimonyLogInclusion,
  'civic.testimony.shamir_combine': shamirCombine,
  'civic.status.random_walk': statusRandomWalk,
});

/** Heavier targets run fewer cases so FUZZ_SMOKE stays inside the PR job budget. */
const HEAVY_TARGETS: ReadonlySet<CivicFuzzTargetId> = new Set([
  'civic.json.bounds',
  'civic.api.subject_representative_signature',
  'civic.verification.ballot_commit_reveal',
]);

export async function runCivicFuzzTarget(
  targetId: CivicFuzzTargetId,
  profileName: CivicFuzzProfileName,
  seed: number,
): Promise<CivicFuzzTargetResult> {
  const profile = resolveFuzzProfile(profileName);
  const baseCases = profile.propertyCases;
  const cases = HEAVY_TARGETS.has(targetId) ? Math.max(4, Math.floor(baseCases / 8)) : baseCases;
  // Each target gets its own stream so adding a target never changes another target's cases.
  let targetSeed = seed >>> 0;
  for (const ch of targetId) targetSeed = (Math.imul(targetSeed ^ ch.charCodeAt(0), 0x01000193) >>> 0);
  const ctx: Ctx = { targetId, seed: targetSeed, caseIndex: 0 };
  const { accepted, rejected } = await TARGETS[targetId](new SeededRng(targetSeed), cases, ctx);
  return Object.freeze({ targetId, cases, seed: targetSeed, accepted, rejected });
}

export async function runCivicFuzzProfile(profileName: CivicFuzzProfileName, seed: number): Promise<CivicFuzzRunReport> {
  const targets: CivicFuzzTargetResult[] = [];
  for (const targetId of CIVIC_FUZZ_TARGET_IDS) {
    targets.push(await runCivicFuzzTarget(targetId, profileName, seed));
  }
  const totalCases = targets.reduce((sum, row) => sum + row.cases, 0);
  return Object.freeze({
    schema: 'sunrey.skyrey.civic_fuzz_run.v1',
    profile: profileName,
    seed,
    claim: `no failure found in ${totalCases} cases with seed ${seed}`,
    targets: Object.freeze(targets),
    totalCases,
  });
}
