/**
 * P9.2 subject representative registry and request signing (I7 right of reply).
 *
 * - Representatives hold Ed25519 keys (SUITE_SUNREY_ED25519_V1); SunRey stores public keys only,
 *   so it cannot forge an institution's reply.
 * - Adding a representative needs two distinct operator approvals plus proof that the institution
 *   controls its official domain (DomainControlProofPort; simulated DNS TXT in tests, no network).
 * - Records are append-only; revocation is a new record.
 * - Requests are signed over method, path, body digest and timestamp, with a ±300 s window and a
 *   replay cache keyed by signature.
 * - I2: representatives act for public institutions, never as individuals with public profiles.
 */

import { createHash, createPublicKey, verify as nodeVerify } from 'node:crypto';

import type { UtcInstant } from '@solstice/domain';

import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';

export const CIP_SUBJECT_REPRESENTATIVE_SIGNING_DOMAIN = 'sunrey/civic/subject_representative/v1' as const;
export const CIP_SUBJECT_REPRESENTATIVE_SIGNATURE_SUITE = 'SUITE_SUNREY_ED25519_V1' as const;

const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

export type SubjectRepresentativeAuthHeaders = Readonly<{
  readonly subjectId: string;
  readonly representativeKeyId: string;
  readonly signedAtUtc: UtcInstant;
  readonly signatureHex: string;
}>;

export type DomainControlProof = Readonly<{
  readonly domain: string;
  /** Challenge token the institution published (for example in a DNS TXT record). */
  readonly challengeToken: string;
}>;

/** Proves that an institution controls its official domain. Implementations must not be live in tests. */
export type DomainControlProofPort = Readonly<{
  readonly verify: (proof: DomainControlProof, expectedToken: string) => boolean;
}>;

/** Simulated DNS TXT check: a fixed map of domain → published TXT values. */
export function simulatedDnsTxtProofPort(txtRecords: ReadonlyMap<string, readonly string[]>): DomainControlProofPort {
  return Object.freeze({
    verify: (proof, expectedToken) =>
      proof.challengeToken === expectedToken && (txtRecords.get(proof.domain) ?? []).includes(expectedToken),
  });
}

export type SubjectRepresentativeRecord = Readonly<{
  readonly kind: 'ADD' | 'REVOKE';
  readonly subjectId: string;
  readonly representativeKeyId: string;
  /** 32 raw Ed25519 public-key bytes, hex. */
  readonly publicKeyHex: string;
  readonly domain: string;
  readonly approvals: readonly string[];
  readonly recordedAtUtc: UtcInstant;
}>;

export type SubjectRepresentativeKeyRegistry = Readonly<{
  /** Active Ed25519 public key for (subject, key id) at `atUtc`, or null. */
  readonly resolvePublicKeyHex: (input: {
    readonly subjectId: string;
    readonly representativeKeyId: string;
    readonly atUtc?: UtcInstant;
  }) => string | null;
}>;

export type AddRepresentativeRefusal =
  | 'TWO_DISTINCT_APPROVALS_REQUIRED'
  | 'DOMAIN_CONTROL_NOT_PROVEN'
  | 'INVALID_PUBLIC_KEY'
  | 'KEY_ID_ALREADY_USED';

export class SubjectRepresentativeRegistry implements SubjectRepresentativeKeyRegistry {
  private readonly records: SubjectRepresentativeRecord[] = [];
  private readonly domainProof: DomainControlProofPort;

  constructor(domainProof: DomainControlProofPort) {
    this.domainProof = domainProof;
  }

  add(input: {
    readonly subjectId: string;
    readonly representativeKeyId: string;
    readonly publicKeyHex: string;
    readonly proof: DomainControlProof;
    readonly expectedChallengeToken: string;
    readonly approvals: readonly string[];
    readonly recordedAtUtc: UtcInstant;
  }): { readonly ok: true; readonly record: SubjectRepresentativeRecord } | { readonly ok: false; readonly code: AddRepresentativeRefusal } {
    if (new Set(input.approvals).size < 2) {
      return { ok: false, code: 'TWO_DISTINCT_APPROVALS_REQUIRED' };
    }
    if (!this.domainProof.verify(input.proof, input.expectedChallengeToken)) {
      return { ok: false, code: 'DOMAIN_CONTROL_NOT_PROVEN' };
    }
    if (!/^[0-9a-f]{64}$/.test(input.publicKeyHex)) {
      return { ok: false, code: 'INVALID_PUBLIC_KEY' };
    }
    if (this.records.some((r) => r.kind === 'ADD' && r.representativeKeyId === input.representativeKeyId)) {
      return { ok: false, code: 'KEY_ID_ALREADY_USED' };
    }
    const record: SubjectRepresentativeRecord = Object.freeze({
      kind: 'ADD',
      subjectId: input.subjectId,
      representativeKeyId: input.representativeKeyId,
      publicKeyHex: input.publicKeyHex,
      domain: input.proof.domain,
      approvals: Object.freeze([...new Set(input.approvals)]),
      recordedAtUtc: requireCanonicalCegUtcInstant(input.recordedAtUtc),
    });
    this.records.push(record);
    return { ok: true, record };
  }

  revoke(input: {
    readonly subjectId: string;
    readonly representativeKeyId: string;
    readonly approvals: readonly string[];
    readonly recordedAtUtc: UtcInstant;
  }): boolean {
    const added = this.records.find(
      (r) => r.kind === 'ADD' && r.subjectId === input.subjectId && r.representativeKeyId === input.representativeKeyId,
    );
    if (!added || new Set(input.approvals).size < 2) {
      return false;
    }
    this.records.push(
      Object.freeze({
        ...added,
        kind: 'REVOKE',
        approvals: Object.freeze([...new Set(input.approvals)]),
        recordedAtUtc: requireCanonicalCegUtcInstant(input.recordedAtUtc),
      }),
    );
    return true;
  }

  history(): readonly SubjectRepresentativeRecord[] {
    return Object.freeze([...this.records]);
  }

  resolvePublicKeyHex(input: {
    readonly subjectId: string;
    readonly representativeKeyId: string;
    readonly atUtc?: UtcInstant;
  }): string | null {
    let active: string | null = null;
    for (const r of this.records) {
      if (r.subjectId !== input.subjectId || r.representativeKeyId !== input.representativeKeyId) {
        continue;
      }
      if (input.atUtc !== undefined && r.recordedAtUtc > input.atUtc) {
        continue;
      }
      active = r.kind === 'ADD' ? r.publicKeyHex : null;
    }
    return active;
  }
}

export function canonicalSubjectRepresentativePayload(input: {
  readonly method: string;
  readonly path: string;
  readonly bodyUtf8: string;
  readonly signedAtUtc: UtcInstant;
  readonly subjectId: string;
  readonly representativeKeyId: string;
}): Buffer {
  const bodyDigest = createHash('sha256').update(input.bodyUtf8, 'utf8').digest('hex');
  return Buffer.from(
    [
      CIP_SUBJECT_REPRESENTATIVE_SIGNING_DOMAIN,
      input.method.toUpperCase(),
      input.path,
      input.subjectId,
      input.representativeKeyId,
      input.signedAtUtc,
      bodyDigest,
    ].join('\n'),
    'utf8',
  );
}

function verifyEd25519(publicKeyHex: string, message: Buffer, signatureHex: string): boolean {
  if (!/^[0-9a-f]{128}$/.test(signatureHex) || !/^[0-9a-f]{64}$/.test(publicKeyHex)) {
    return false;
  }
  try {
    const key = createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(publicKeyHex, 'hex')]),
      format: 'der',
      type: 'spki',
    });
    return nodeVerify(null, message, key, Buffer.from(signatureHex, 'hex'));
  } catch {
    return false;
  }
}

/** Replay cache: a signature is accepted once within its validity window. */
export class SubjectRepresentativeReplayCache {
  private readonly seen = new Map<string, number>();
  private readonly windowMs: number;
  constructor(windowMs = 600_000) {
    this.windowMs = windowMs;
  }
  /** Returns true when first seen (and records it); false on replay. */
  admit(signatureHex: string, nowMs: number): boolean {
    for (const [sig, at] of this.seen) {
      if (nowMs - at > this.windowMs) {
        this.seen.delete(sig);
      }
    }
    if (this.seen.has(signatureHex)) {
      return false;
    }
    this.seen.set(signatureHex, nowMs);
    return true;
  }
}

export function verifySubjectRepresentativeRequest(input: {
  readonly method: string;
  readonly path: string;
  readonly bodyUtf8: string;
  readonly headers: SubjectRepresentativeAuthHeaders;
  readonly registry: SubjectRepresentativeKeyRegistry;
  readonly replayCache?: SubjectRepresentativeReplayCache;
  readonly maxSkewMs?: number;
  readonly nowUtc: UtcInstant;
}): boolean {
  const signedAtUtc = requireCanonicalCegUtcInstant(input.headers.signedAtUtc);
  const nowMs = Date.parse(input.nowUtc);
  const signedMs = Date.parse(signedAtUtc);
  const maxSkew = input.maxSkewMs ?? 300_000;
  if (!Number.isFinite(nowMs) || !Number.isFinite(signedMs) || Math.abs(nowMs - signedMs) > maxSkew) {
    return false;
  }
  const publicKeyHex = input.registry.resolvePublicKeyHex({
    subjectId: input.headers.subjectId,
    representativeKeyId: input.headers.representativeKeyId,
    atUtc: input.nowUtc,
  });
  if (publicKeyHex === null) {
    return false;
  }
  const message = canonicalSubjectRepresentativePayload({
    method: input.method,
    path: input.path,
    bodyUtf8: input.bodyUtf8,
    signedAtUtc,
    subjectId: input.headers.subjectId,
    representativeKeyId: input.headers.representativeKeyId,
  });
  if (!verifyEd25519(publicKeyHex, message, input.headers.signatureHex)) {
    return false;
  }
  return input.replayCache ? input.replayCache.admit(input.headers.signatureHex, nowMs) : true;
}

// ── Simulation fixture (not production) ─────────────────────────────────────────────────────────────

import { createPrivateKey, sign as nodeSign } from 'node:crypto';

const ED25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');
const FIXTURE_SEED_LABEL = 'CIP_SUBJECT_REP_FIXTURE_NOT_FOR_PRODUCTION';

function fixtureSeed(subjectId: string, representativeKeyId: string): Buffer {
  return createHash('sha256').update(`${FIXTURE_SEED_LABEL}|${subjectId}|${representativeKeyId}`).digest();
}

function fixturePrivateKey(subjectId: string, representativeKeyId: string) {
  return createPrivateKey({
    key: Buffer.concat([ED25519_PKCS8_PREFIX, fixtureSeed(subjectId, representativeKeyId)]),
    format: 'der',
    type: 'pkcs8',
  });
}

function fixturePublicKeyHex(subjectId: string, representativeKeyId: string): string {
  const spki = createPublicKey(fixturePrivateKey(subjectId, representativeKeyId)).export({ format: 'der', type: 'spki' });
  return Buffer.from(spki).subarray(ED25519_SPKI_PREFIX.length).toString('hex');
}

/**
 * Simulation/testnet fixture registry: deterministic Ed25519 keys for `cip.rep.*` key ids. Holds public
 * keys only on the verifying side; the matching private keys exist only in fixture signing helpers.
 */
export function fixtureSubjectRepresentativeKeyRegistry(): SubjectRepresentativeKeyRegistry {
  return Object.freeze({
    resolvePublicKeyHex: ({ subjectId, representativeKeyId }) => {
      if (!representativeKeyId.startsWith('cip.rep.') || representativeKeyId.length < 12) {
        return null;
      }
      return fixturePublicKeyHex(subjectId, representativeKeyId);
    },
  });
}

/** Signs a request as a fixture representative (tests and simulation demos only). */
export function signSubjectRepresentativeRequestAsFixture(input: {
  readonly method: string;
  readonly path: string;
  readonly bodyUtf8: string;
  readonly signedAtUtc: UtcInstant;
  readonly subjectId: string;
  readonly representativeKeyId: string;
}): string {
  const signedAtUtc = requireCanonicalCegUtcInstant(input.signedAtUtc);
  const message = canonicalSubjectRepresentativePayload({ ...input, signedAtUtc });
  return nodeSign(null, message, fixturePrivateKey(input.subjectId, input.representativeKeyId)).toString('hex');
}
