/**
 * P9.8 civic SDK: typed clients for the Integrity API (/v1/integrity), the Verification API
 * (/v1/verification) and the SkyRey chain reads (/v1/skyrey), plus the independent verifiers.
 *
 * Every Integrity and Verification response is a cip.api_envelope.v1 body; the client recomputes its
 * envelopeDigest before returning it (set verifyEnvelopes: false only for debugging). Requests go
 * through an injected fetch so tests never touch the network.
 */

import { verifyEnvelope } from '@solstice/civic-integrity/verifiers';

export {
  rebuildAsOf,
  replayGate,
  replayMeasure,
  verifyEmission,
  verifyEnvelope,
  verifyInclusion,
  type CivicInclusionProof,
  type PublishedEmission,
  type VerificationOutcome,
} from '@solstice/civic-integrity/verifiers';

export type CivicFetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string | undefined }) => Promise<{
  readonly status: number;
  readonly headers?: { get(name: string): string | null };
  text(): Promise<string>;
}>;

export type CivicClientOptions = Readonly<{
  readonly baseUrl: string;
  readonly fetch: CivicFetch;
  /** Optional developer key for higher rate limits and the full export (never required for reads). */
  readonly apiKey?: string;
  readonly verifyEnvelopes?: boolean;
}>;

export type CipEnvelope<T = unknown> = Readonly<{
  readonly schema: 'cip.api_envelope.v1';
  readonly data: T;
  readonly dataState: string;
  readonly networkState: string;
  readonly asOf: string;
  readonly mode: 'asKnown' | 'asPublished';
  readonly provenance: Readonly<Record<string, unknown>>;
  readonly legalReviewState: string;
  readonly labels: readonly string[];
  readonly page?: Readonly<{ readonly nextCursor: string | null }>;
  readonly envelopeDigest: string;
}>;

export type CivicApiErrorBody = Readonly<{
  readonly code: string;
  readonly message: string;
  readonly retryable: boolean;
  readonly details?: Readonly<Record<string, unknown>>;
}>;

export class CivicApiError extends Error {
  readonly status: number;
  readonly body: CivicApiErrorBody | undefined;
  constructor(status: number, body: CivicApiErrorBody | undefined) {
    super(body ? `${body.code}: ${body.message}` : `HTTP ${status}`);
    this.name = 'CivicApiError';
    this.status = status;
    this.body = body;
  }
}

export type AsOfQuery = Readonly<{ readonly asOf?: string | undefined; readonly mode?: 'asKnown' | 'asPublished' | undefined }>;
export type PageQuery = AsOfQuery & Readonly<{ readonly cursor?: string | undefined; readonly limit?: number | undefined }>;

function query(params: Readonly<Record<string, string | number | undefined>>): string {
  const entries = Object.entries(params).filter((e): e is [string, string | number] => e[1] !== undefined);
  if (entries.length === 0) {
    return '';
  }
  return `?${entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&')}`;
}

const seg = (value: string): string => encodeURIComponent(value);

class Transport {
  readonly #options: CivicClientOptions;
  constructor(options: CivicClientOptions) {
    this.#options = options;
  }

  async raw(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; text: string }> {
    const allHeaders: Record<string, string> = { accept: 'application/json' };
    if (this.#options.apiKey) {
      allHeaders.authorization = `Bearer ${this.#options.apiKey}`;
    }
    Object.assign(allHeaders, headers);
    if (body !== undefined) {
      allHeaders['content-type'] = 'application/json';
    }
    const response = await this.#options.fetch(`${this.#options.baseUrl.replace(/\/$/, '')}${path}`, {
      method,
      headers: allHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, text: await response.text() };
  }

  async envelope<T>(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<CipEnvelope<T>> {
    const { status, text } = await this.raw(method, path, body, headers);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new CivicApiError(status, undefined);
    }
    if (status >= 400) {
      const err = (parsed as { error?: CivicApiErrorBody }).error;
      throw new CivicApiError(status, err);
    }
    if (this.#options.verifyEnvelopes !== false) {
      const outcome = verifyEnvelope(parsed);
      if (!outcome.ok) {
        throw new CivicApiError(status, { code: 'ENVELOPE_INVALID', message: outcome.reason, retryable: false });
      }
    }
    return parsed as CipEnvelope<T>;
  }

  async json<T>(path: string): Promise<T> {
    const { status, text } = await this.raw('GET', path);
    const parsed = JSON.parse(text) as T & { error?: CivicApiErrorBody };
    if (status >= 400) {
      throw new CivicApiError(status, parsed.error);
    }
    return parsed;
  }
}

/** Follows page.nextCursor until exhausted. */
export async function* paginateCivic<T>(
  fetchPage: (cursor: string | undefined) => Promise<CipEnvelope<{ readonly items: readonly T[] }>>,
): AsyncGenerator<T> {
  let cursor: string | undefined;
  do {
    const page = await fetchPage(cursor);
    for (const item of page.data.items ?? []) {
      yield item;
    }
    cursor = page.page?.nextCursor ?? undefined;
  } while (cursor);
}

export type RepresentativeSignature = Readonly<{
  readonly subjectId: string;
  readonly keyId: string;
  readonly signedAt: string;
  readonly signatureHex: string;
}>;

export class IntegrityClient {
  readonly #t: Transport;
  constructor(t: Transport) {
    this.#t = t;
  }
  bootstrap() {
    return this.#t.envelope('GET', '/v1/integrity/bootstrap');
  }
  subjects(q: PageQuery = {}) {
    return this.#t.envelope<{ items: readonly unknown[] }>('GET', `/v1/integrity/subjects${query(q)}`);
  }
  subject(id: string, q: AsOfQuery = {}) {
    return this.#t.envelope('GET', `/v1/integrity/subjects/${seg(id)}${query(q)}`);
  }
  sources(q: PageQuery = {}) {
    return this.#t.envelope<{ items: readonly unknown[] }>('GET', `/v1/integrity/sources${query(q)}`);
  }
  source(id: string, q: AsOfQuery = {}) {
    return this.#t.envelope('GET', `/v1/integrity/sources/${seg(id)}${query(q)}`);
  }
  snapshot(id: string) {
    return this.#t.envelope('GET', `/v1/integrity/snapshots/${seg(id)}`);
  }
  evidenceBatch(root: string, leaf?: string) {
    return this.#t.envelope<{
      batchRoot: string;
      leaves: readonly string[];
      leafCount: number;
      inclusionProof: { leafDigest: string; leafIndex: number; siblings: readonly string[] } | null;
    }>('GET', `/v1/integrity/evidence-batches/${seg(root)}${query({ leaf })}`);
  }
  graphNode(id: string, q: AsOfQuery = {}) {
    return this.#t.envelope('GET', `/v1/integrity/graph/nodes/${seg(id)}${query(q)}`);
  }
  graphEdges(q: PageQuery & { readonly nodeId?: string } = {}) {
    return this.#t.envelope<{ items: readonly unknown[] }>('GET', `/v1/integrity/graph/edges${query(q)}`);
  }
  commitments(q: PageQuery & { readonly subjectId?: string } = {}) {
    return this.#t.envelope<{ items: readonly unknown[] }>('GET', `/v1/integrity/commitments${query(q)}`);
  }
  commitment(id: string, q: AsOfQuery = {}) {
    return this.#t.envelope('GET', `/v1/integrity/commitments/${seg(id)}${query(q)}`);
  }
  claim(id: string, q: AsOfQuery = {}) {
    return this.#t.envelope('GET', `/v1/integrity/claims/${seg(id)}${query(q)}`);
  }
  gateDecision(claimId: string, q: AsOfQuery = {}) {
    return this.#t.envelope('GET', `/v1/integrity/gate-decisions/${seg(claimId)}${query(q)}`);
  }
  claimRebuttals(claimId: string) {
    return this.#t.envelope('GET', `/v1/integrity/claims/${seg(claimId)}/rebuttals`);
  }
  claimChallenges(claimId: string) {
    return this.#t.envelope('GET', `/v1/integrity/claims/${seg(claimId)}/challenges`);
  }
  /** Files a rebuttal signed by a registered subject representative (Ed25519, P9.2). */
  fileRebuttal(claimId: string, body: unknown, signature: RepresentativeSignature, idempotencyKey: string) {
    return this.#t.envelope('POST', `/v1/integrity/claims/${seg(claimId)}/rebuttals`, body, {
      'idempotency-key': idempotencyKey,
      'x-civic-subject-id': signature.subjectId,
      'x-civic-representative-key-id': signature.keyId,
      'x-civic-signature-timestamp': signature.signedAt,
      'x-civic-signature': signature.signatureHex,
    });
  }
  fileChallenge(claimId: string, body: unknown, idempotencyKey: string) {
    return this.#t.envelope('POST', `/v1/integrity/claims/${seg(claimId)}/challenges`, body, {
      'idempotency-key': idempotencyKey,
    });
  }
  /** One page of the as-of export (NDJSON text). */
  async exportPage(q: AsOfQuery & { readonly cursor?: string } = {}): Promise<string> {
    const { status, text } = await this.#t.raw('GET', `/v1/integrity/export${query(q)}`, undefined, { accept: 'application/x-ndjson' });
    if (status >= 400) {
      throw new CivicApiError(status, (JSON.parse(text) as { error?: CivicApiErrorBody }).error);
    }
    return text;
  }
  /** Replays the event log as JSON (P9.7); use an SSE client against /v1/integrity/events for live streams. */
  events(q: Readonly<{ readonly subscribe?: string; readonly fromSequence?: number }> = {}) {
    return this.#t.envelope<{ events: readonly unknown[] }>('GET', `/v1/integrity/events${query({ ...q, format: 'json' })}`);
  }
}

export class VerificationClient {
  readonly #t: Transport;
  constructor(t: Transport) {
    this.#t = t;
  }
  redeemToken(body: unknown) {
    return this.#t.envelope('POST', '/v1/verification/tokens/redeem', body);
  }
  assignments(sessionToken: string) {
    return this.#t.envelope('GET', '/v1/verification/assignments', undefined, { authorization: `VerifierSession ${sessionToken}` });
  }
  commitBallot(body: unknown, sessionToken: string) {
    return this.#t.envelope('POST', '/v1/verification/ballots/commit', body, { authorization: `VerifierSession ${sessionToken}` });
  }
  revealBallot(body: unknown, sessionToken: string) {
    return this.#t.envelope('POST', '/v1/verification/ballots/reveal', body, { authorization: `VerifierSession ${sessionToken}` });
  }
  goldFeedback(sessionToken: string) {
    return this.#t.envelope('GET', '/v1/verification/gold-feedback', undefined, { authorization: `VerifierSession ${sessionToken}` });
  }
  requestVouchers(body: unknown, sessionToken: string) {
    return this.#t.envelope('POST', '/v1/verification/vouchers/request', body, { authorization: `VerifierSession ${sessionToken}` });
  }
  epoch(epoch: string | number) {
    return this.#t.envelope('GET', `/v1/verification/epochs/${seg(String(epoch))}`);
  }
}

/** SkyRey chain reads. These carry the chain RPC state envelope, not cip.api_envelope (ADR-0057). */
export class SkyReyClient {
  readonly #t: Transport;
  constructor(t: Transport) {
    this.#t = t;
  }
  asset() {
    return this.#t.json('/v1/skyrey/asset');
  }
  epochs() {
    return this.#t.json('/v1/skyrey/epochs');
  }
  epoch(epoch: string | number) {
    return this.#t.json(`/v1/skyrey/epochs/${seg(String(epoch))}`);
  }
  settlementRoot(epoch: string | number) {
    return this.#t.json(`/v1/skyrey/settlement-roots/${seg(String(epoch))}`);
  }
  voucherKeys(epoch: string | number) {
    return this.#t.json(`/v1/skyrey/vouchers/keys/${seg(String(epoch))}`);
  }
  voucherSpent(serialDigest: string) {
    return this.#t.json(`/v1/skyrey/vouchers/spent/${seg(serialDigest)}`);
  }
  authorities() {
    return this.#t.json('/v1/skyrey/authorities');
  }
  evidenceAnchor(txId: string) {
    return this.#t.json(`/v1/skyrey/anchors/${seg(txId)}`);
  }
  markets() {
    return this.#t.json('/v1/skyrey/markets');
  }
}

export type CivicClient = Readonly<{
  readonly integrity: IntegrityClient;
  readonly verification: VerificationClient;
  readonly skyrey: SkyReyClient;
}>;

export function createCivicClient(options: CivicClientOptions): CivicClient {
  const transport = new Transport(options);
  return Object.freeze({
    integrity: new IntegrityClient(transport),
    verification: new VerificationClient(transport),
    skyrey: new SkyReyClient(transport),
  });
}
