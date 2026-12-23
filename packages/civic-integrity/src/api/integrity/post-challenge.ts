import { randomUUID } from 'node:crypto';

import type { UtcInstant } from '@solstice/domain';

import { fileThirdPartyChallenge } from '../../claim-engine/challenge.ts';
import { CIVIC_THIRD_PARTY_CHALLENGE_BOND_MINOR_UNITS } from '../../claim-engine/params.ts';
import { challengeBondPortFromEscrowRegistry, type EscrowLockRegistry } from '../bonds.ts';
import { considerationEpochForFiling } from '../epoch.ts';
import {
  credentialHasCivicScope,
  CIVIC_DEVELOPER_SCOPE_CHALLENGE,
  type CivicDeveloperKeyRegistry,
} from '../developer-auth.ts';
import { wrapCivicIntegrityResponse } from '../envelope.ts';
import type { CivicApiResult } from '../errors.ts';
import { CIP_API_CHALLENGE_RATE_PER_HOUR, CIP_API_MAX_STATEMENT_UTF8_BYTES } from '../limits.ts';
import type { CivicDueProcessReceipt, FileChallengeRequest } from '../types.ts';
import type { CivicIntegrityApiStore } from '../store.ts';

function parseChallengeBody(body: unknown): FileChallengeRequest | null {
  if (body === null || typeof body !== 'object') {
    return null;
  }
  const rec = body as Record<string, unknown>;
  const bond = rec.bond;
  const sources = rec.sources;
  if (bond === null || typeof bond !== 'object') {
    return null;
  }
  const bondRec = bond as Record<string, unknown>;
  if (typeof bondRec.lockId !== 'string' || typeof bondRec.transferId !== 'string') {
    return null;
  }
  if (!Array.isArray(sources)) {
    return null;
  }
  const statement = rec.statement;
  return Object.freeze({
    bond: Object.freeze({ transferId: bondRec.transferId, lockId: bondRec.lockId }),
    sources: Object.freeze(sources as FileChallengeRequest['sources']),
    ...(typeof statement === 'string' ? { statement } : {}),
  });
}

export function postIntegrityChallengeHandler(input: {
  readonly store: CivicIntegrityApiStore;
  readonly claimId: string;
  readonly bodyUtf8: string;
  readonly body: unknown;
  readonly idempotencyKey: string;
  readonly developerApiKey: string;
  readonly developerRegistry: CivicDeveloperKeyRegistry;
  readonly escrowLocks: EscrowLockRegistry;
  readonly nowUtc: UtcInstant;
}): CivicApiResult<ReturnType<typeof wrapCivicIntegrityResponse<CivicDueProcessReceipt>>> {
  const operation = 'POST /v1/integrity/claims/{claimId}/challenges';
  const credential = input.developerRegistry.resolveApiKey(input.developerApiKey);
  if (credential === null || !credentialHasCivicScope(credential.scopes, CIVIC_DEVELOPER_SCOPE_CHALLENGE)) {
    return Object.freeze({
      ok: false,
      status: 401,
      body: Object.freeze({ error: 'UNAUTHENTICATED', message: 'developer key missing civic:challenge scope' }),
    });
  }
  const idempotency = input.store.resolveIdempotentRequest({
    key: input.idempotencyKey,
    actor: credential.credentialId,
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
  const dossier = input.store.dossierAsOf(input.claimId, input.nowUtc);
  if (dossier === null) {
    return Object.freeze({
      ok: false,
      status: 404,
      body: Object.freeze({ error: 'NOT_FOUND', message: 'claim not found' }),
    });
  }
  const parsed = parseChallengeBody(input.body);
  if (parsed === null) {
    return Object.freeze({
      ok: false,
      status: 400,
      body: Object.freeze({ error: 'VALIDATION_FAILED', message: 'invalid challenge body' }),
    });
  }
  if (parsed.statement !== undefined) {
    const statementBytes = new TextEncoder().encode(parsed.statement);
    if (statementBytes.byteLength > CIP_API_MAX_STATEMENT_UTF8_BYTES) {
      return Object.freeze({
        ok: false,
        status: 400,
        body: Object.freeze({ error: 'VALIDATION_FAILED', message: 'statement exceeds size limit' }),
      });
    }
  }
  const rateBucket = `challenge|${credential.credentialId}|${input.claimId}`;
  const count = input.store.noteRate(rateBucket, Date.parse(input.nowUtc));
  if (count > CIP_API_CHALLENGE_RATE_PER_HOUR) {
    return Object.freeze({
      ok: false,
      status: 429,
      body: Object.freeze({ error: 'RATE_LIMITED', message: 'challenge rate limit exceeded' }),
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
  const bonds = challengeBondPortFromEscrowRegistry(input.escrowLocks);
  const challengeId = `civic.challenge.${randomUUID()}`;
  const filed = fileThirdPartyChallenge({
    challengeId,
    dossier,
    challengerMemberId: credential.memberId,
    citations,
    filedAtUtc: input.nowUtc,
    bondLockId: parsed.bond.lockId,
    bonds,
  });
  if (!filed.ok) {
    const status = filed.error.code === 'MISSING_BOND' ? 402 : 400;
    const error = filed.error.code === 'MISSING_BOND' ? ('MISSING_BOND' as const) : ('VALIDATION_FAILED' as const);
    return Object.freeze({
      ok: false,
      status,
      body: Object.freeze({ error, message: filed.error.message }),
    });
  }
  input.store.upsertDossier(filed.value.dossier, input.nowUtc);
  const considerationEpochId = considerationEpochForFiling(input.nowUtc);
  const receipt: CivicDueProcessReceipt = Object.freeze({
    id: challengeId,
    claimId: input.claimId,
    anchorReference: Object.freeze({ status: 'NOT_ANCHORED_YET' }),
    considerationEpochId,
    filedAtUtc: input.nowUtc as string,
  });
  const view = Object.freeze({
    challengeId,
    claimId: input.claimId,
    bondLockId: parsed.bond.lockId,
    bondAmountMinor: CIVIC_THIRD_PARTY_CHALLENGE_BOND_MINOR_UNITS.toString(),
    sources: parsed.sources,
    filedAtUtc: input.nowUtc as string,
    anchorReference: receipt.anchorReference,
    considerationEpochId,
  });
  input.store.appendChallenge(Object.freeze({ view, citations }), input.nowUtc);
  const wrapped = wrapCivicIntegrityResponse({
    tradingProfile: input.store.tradingProfile,
    asOfUtc: input.nowUtc,
    data: receipt,
  });
  const responseJson = JSON.stringify(wrapped);
  const remembered = input.store.rememberIdempotentResponse({
    key: input.idempotencyKey,
    actor: credential.credentialId,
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