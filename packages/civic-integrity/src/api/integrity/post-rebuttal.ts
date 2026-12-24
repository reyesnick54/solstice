import { randomUUID } from 'node:crypto';

import type { UtcInstant } from '@solstice/domain';

import { fileInstitutionalRebuttal } from '../../claim-engine/rebuttal.ts';
import type { InstitutionalAuthPort } from '../../claim-engine/ports.ts';
import { considerationEpochForFiling } from '../epoch.ts';
import { wrapCivicIntegrityResponse } from '../envelope.ts';
import type { CivicApiResult } from '../errors.ts';
import { CIP_API_MAX_STATEMENT_UTF8_BYTES, CIP_API_REBUTTAL_RATE_PER_HOUR } from '../limits.ts';
import {
  encodeStructuredRebuttalStatement,
  isCivicRebuttalReasonCode,
  type CivicRebuttalReasonCode,
} from '../rebuttal-codes.ts';
import type { SubjectRepresentativeAuthHeaders } from '../subject-representative-signing.ts';
import {
  verifySubjectRepresentativeRequest,
  type SubjectRepresentativeKeyRegistry,
  type SubjectRepresentativeReplayCache,
} from '../subject-representative-signing.ts';
import type { CivicDueProcessReceipt, FileRebuttalRequest } from '../types.ts';
import type { CivicIntegrityApiStore } from '../store.ts';

function parseRebuttalBody(body: unknown): FileRebuttalRequest | null {
  if (body === null || typeof body !== 'object') {
    return null;
  }
  const rec = body as Record<string, unknown>;
  const reasonCode = rec.reasonCode;
  const statement = rec.statement;
  const sources = rec.sources;
  if (typeof reasonCode !== 'string' || !isCivicRebuttalReasonCode(reasonCode)) {
    return null;
  }
  if (typeof statement !== 'string') {
    return null;
  }
  if (!Array.isArray(sources)) {
    return null;
  }
  return Object.freeze({
    reasonCode: reasonCode as CivicRebuttalReasonCode,
    statement,
    sources: Object.freeze(sources as FileRebuttalRequest['sources']),
  });
}

export function postIntegrityRebuttalHandler(input: {
  readonly store: CivicIntegrityApiStore;
  readonly claimId: string;
  readonly bodyUtf8: string;
  readonly body: unknown;
  readonly path: string;
  readonly method: string;
  readonly idempotencyKey: string;
  readonly representative: SubjectRepresentativeAuthHeaders;
  readonly keyRegistry: SubjectRepresentativeKeyRegistry;
  readonly replayCache?: SubjectRepresentativeReplayCache;
  readonly auth: InstitutionalAuthPort;
  readonly nowUtc: UtcInstant;
}): CivicApiResult<ReturnType<typeof wrapCivicIntegrityResponse<CivicDueProcessReceipt>>> {
  const operation = 'POST /v1/integrity/claims/{claimId}/rebuttals';
  if (
    !verifySubjectRepresentativeRequest({
      method: input.method,
      path: input.path,
      bodyUtf8: input.bodyUtf8,
      headers: input.representative,
      registry: input.keyRegistry,
      nowUtc: input.nowUtc,
    })
  ) {
    return Object.freeze({
      ok: false,
      status: 401,
      body: Object.freeze({ error: 'UNAUTHENTICATED', message: 'invalid subject representative signature' }),
    });
  }
  const idempotency = input.store.resolveIdempotentRequest({
    key: input.idempotencyKey,
    actor: input.representative.representativeKeyId,
    operation,
    canonicalContent: input.bodyUtf8,
  });
  if (idempotency.outcome === 'CONFLICT') {
    return Object.freeze({
      ok: false,
      status: 409,
      body: Object.freeze({ error: 'IDEMPOTENCY_CONFLICT', message: 'idempotency key reused with different payload' }),
    });
  }
  if (idempotency.outcome === 'REPLAY') {
    return Object.freeze({
      ok: true,
      status: 200,
      body: JSON.parse(idempotency.responseJson) as ReturnType<typeof wrapCivicIntegrityResponse<CivicDueProcessReceipt>>,
    });
  }
  // A signature is accepted for one new filing only; an identical idempotent retry was answered above.
  if (input.replayCache && !input.replayCache.admit(input.representative.signatureHex, Date.parse(input.nowUtc))) {
    return Object.freeze({
      ok: false,
      status: 401,
      body: Object.freeze({ error: 'UNAUTHENTICATED', message: 'subject representative signature already used' }),
    });
  }
  const dossier = input.store.dossierAsOf(input.claimId, input.nowUtc);
  if (dossier === null) {
    return Object.freeze({
      ok: false,
      status: 404,
      body: Object.freeze({ error: 'NOT_FOUND', message: 'claim not found' }),
    });
  }
  if (input.representative.subjectId !== dossier.context.subjectId) {
    return Object.freeze({
      ok: false,
      status: 403,
      body: Object.freeze({ error: 'FORBIDDEN', message: 'representative subject does not match claim subject' }),
    });
  }
  const parsed = parseRebuttalBody(input.body);
  if (parsed === null) {
    return Object.freeze({
      ok: false,
      status: 400,
      body: Object.freeze({ error: 'VALIDATION_FAILED', message: 'invalid rebuttal body' }),
    });
  }
  const statementBytes = new TextEncoder().encode(parsed.statement);
  if (statementBytes.byteLength > CIP_API_MAX_STATEMENT_UTF8_BYTES) {
    return Object.freeze({
      ok: false,
      status: 400,
      body: Object.freeze({ error: 'VALIDATION_FAILED', message: 'statement exceeds size limit' }),
    });
  }
  const rateBucket = `rebuttal|${input.representative.representativeKeyId}|${input.claimId}`;
  const count = input.store.noteRate(rateBucket, Date.parse(input.nowUtc));
  if (count > CIP_API_REBUTTAL_RATE_PER_HOUR) {
    return Object.freeze({
      ok: false,
      status: 429,
      body: Object.freeze({ error: 'RATE_LIMITED', message: 'rebuttal rate limit exceeded' }),
    });
  }
  let citations;
  try {
    citations = input.store.resolveSources(parsed.sources);
  } catch (error) {
    return Object.freeze({
      ok: false,
      status: 400,
      body: Object.freeze({
        error: 'VALIDATION_FAILED',
        message: error instanceof Error ? error.message : 'invalid sources',
      }),
    });
  }
  const rebuttalId = `civic.rebuttal.${randomUUID()}`;
  const statementUtf8 = encodeStructuredRebuttalStatement({
    reasonCode: parsed.reasonCode,
    statement: parsed.statement,
  });
  const filed = fileInstitutionalRebuttal({
    rebuttalId,
    dossier,
    subjectId: dossier.context.subjectId,
    statementUtf8,
    citations,
    filedAtUtc: input.nowUtc,
    auth: input.auth,
    authProof: Object.freeze({
      subjectId: dossier.context.subjectId,
      channelId: input.representative.representativeKeyId,
      authenticatedAt: input.nowUtc,
    }),
  });
  if (!filed.ok) {
    const status = filed.error.code === 'UNAUTHENTICATED_SUBJECT' ? 401 : 400;
    return Object.freeze({
      ok: false,
      status,
      body: Object.freeze({ error: 'VALIDATION_FAILED', message: filed.error.message }),
    });
  }
  input.store.upsertDossier(filed.value.dossier, input.nowUtc);
  const considerationEpochId = considerationEpochForFiling(input.nowUtc);
  const receipt: CivicDueProcessReceipt = Object.freeze({
    id: rebuttalId,
    claimId: input.claimId,
    anchorReference: Object.freeze({ status: 'NOT_ANCHORED_YET' }),
    considerationEpochId,
    filedAtUtc: input.nowUtc as string,
  });
  const view = Object.freeze({
    rebuttalId,
    claimId: input.claimId,
    subjectId: dossier.context.subjectId,
    reasonCode: parsed.reasonCode,
    statement: parsed.statement,
    sources: parsed.sources,
    rebuttalAnchorDigest: filed.value.event.rebuttalAnchorDigest,
    filedAtUtc: input.nowUtc as string,
    anchorReference: receipt.anchorReference,
    considerationEpochId,
  });
  input.store.appendRebuttal(Object.freeze({ view, citations }), input.nowUtc);
  const wrapped = wrapCivicIntegrityResponse({
    tradingProfile: input.store.tradingProfile,
    asOfUtc: input.nowUtc,
    data: receipt,
  });
  const responseJson = JSON.stringify(wrapped);
  const remembered = input.store.rememberIdempotentResponse({
    key: input.idempotencyKey,
    actor: input.representative.representativeKeyId,
    operation,
    canonicalContent: input.bodyUtf8,
    responseJson,
  });
  if (remembered === 'CONFLICT') {
    return Object.freeze({
      ok: false,
      status: 409,
      body: Object.freeze({ error: 'IDEMPOTENCY_CONFLICT', message: 'idempotency key reused with different payload' }),
    });
  }
  return Object.freeze({ ok: true, status: 201, body: wrapped });
}