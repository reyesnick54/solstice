import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import { presentClaimDossier } from '../claim-engine/dossier.ts';
import { fileInstitutionalRebuttal } from '../claim-engine/rebuttal.ts';
import type { InstitutionalAuthPort } from '../claim-engine/ports.ts';
import { wave4SourceAdmissions } from '../sources/fixtures.ts';
import {
  ballotCommitmentSubmission,
  commitBallot,
  revealBallot,
  type BallotPlaintext,
} from '../verification/ballots.ts';
import { claimNullifier, epochPseudonym, verifierPseudonymFromSecret } from '../verification/identity.ts';
import { assertAccess, type CivicApiAuthContext, CivicPlatformApiError } from './access.ts';
import {
  decimalStringFromQ32,
  defaultCivicApiLabels,
  type CivicDataState,
  type CivicEnvelopeContext,
  type CivicResponseEnvelope,
  wrapCivicEnvelope,
} from './civic-platform-envelope.ts';
import { assertNoI4QueryParams, assertNoI4ResponseFields } from './i4-guard.ts';
import { scanPublicCivicJson } from './i3-scan.ts';
import { CIVIC_API_DEFAULT_AS_OF } from './constants.ts';
import type { CivicApiRuntime } from './runtime-ports.ts';

export type CivicHandlerEnvironment = 'simulation' | 'sandbox' | 'production';

export type CivicHandlerDeps = Readonly<{
  readonly runtime: CivicApiRuntime;
  readonly environment: CivicHandlerEnvironment;
  readonly deploymentTier: string;
}>;

function dataStateFor(environment: CivicHandlerEnvironment): CivicDataState {
  if (environment === 'sandbox') {
    return 'SANDBOX';
  }
  if (environment === 'production') {
    return 'RESEARCH';
  }
  return 'SIMULATION';
}

function parseAsOf(raw: string | undefined, fallback: UtcInstant): UtcInstant {
  if (!raw) {
    return fallback;
  }
  return asUtcInstant(raw);
}

function envelopeCtx(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  asOfUtc: UtcInstant,
  accessClass: CivicEnvelopeContext['accessClass'],
): CivicEnvelopeContext {
  return Object.freeze({
    asOfUtc,
    dataState: dataStateFor(deps.environment),
    accessClass,
    labels: defaultCivicApiLabels(accessClass),
  });
}

function respond<T>(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  asOfUtc: UtcInstant,
  accessClass: CivicEnvelopeContext['accessClass'],
  data: T,
): CivicResponseEnvelope<T> {
  const envelope = wrapCivicEnvelope(data, envelopeCtx(deps, auth, asOfUtc, accessClass));
  scanPublicCivicJson(envelope, 'payload', { allowVerifierRefs: accessClass === 'CIVIC_VERIFIER' });
  assertNoI4ResponseFields(envelope);
  return envelope;
}

export function getMeta(deps: CivicHandlerDeps, auth: CivicApiAuthContext): CivicResponseEnvelope<unknown> {
  assertAccess(auth, 'CIVIC_PUBLIC_READ');
  return respond(deps, auth, CIVIC_API_DEFAULT_AS_OF, 'CIVIC_PUBLIC_READ', {
    schema: 'sunrey.civic.platform_meta.v1',
    apiVersion: 'v1',
    publicationEnabled: false,
    legalReviewState: 'RESEARCH_REQUIRED',
    environment: deps.environment,
    deploymentTier: deps.deploymentTier,
    defaultAsOfUtc: CIVIC_API_DEFAULT_AS_OF,
    fixtureClockUtc: deps.runtime.clock.now(),
  });
}

export function listSubjects(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  query: Readonly<Record<string, string>>,
): CivicResponseEnvelope<unknown> {
  assertNoI4QueryParams(query);
  assertAccess(auth, 'CIVIC_PUBLIC_READ');
  const asOf = parseAsOf(query.asOf, CIVIC_API_DEFAULT_AS_OF);
  return respond(deps, auth, asOf, 'CIVIC_PUBLIC_READ', {
    subjects: deps.runtime.listFixtureSubjects().map((subjectId) => Object.freeze({ subjectId, subjectKind: 'INSTITUTION' })),
  });
}

export function getSubject(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  subjectId: string,
  query: Readonly<Record<string, string>>,
): CivicResponseEnvelope<unknown> {
  assertNoI4QueryParams(query);
  assertAccess(auth, 'CIVIC_PUBLIC_READ');
  const asOf = parseAsOf(query.asOf, CIVIC_API_DEFAULT_AS_OF);
  const known = deps.runtime.listFixtureSubjects();
  if (!known.includes(subjectId)) {
    throw new CivicPlatformApiError({ code: 'NOT_FOUND', message: 'subject not found', httpStatus: 404 });
  }
  return respond(deps, auth, asOf, 'CIVIC_PUBLIC_READ', {
    subjectId,
    subjectKind: 'INSTITUTION',
    asOfUtc: asOf,
  });
}

export function listClaims(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  query: Readonly<Record<string, string>>,
): CivicResponseEnvelope<unknown> {
  assertNoI4QueryParams(query);
  assertAccess(auth, 'CIVIC_PUBLIC_READ');
  const asOf = parseAsOf(query.asOf, CIVIC_API_DEFAULT_AS_OF);
  const claims = deps.runtime.listClaims().map((row) =>
    Object.freeze({
      claimId: row.claimId,
      subjectId: row.subjectId,
      kind: row.kind,
      recordDigest: row.recordDigest,
      recordedAtUtc: row.recordedAtUtc,
    }),
  );
  return respond(deps, auth, asOf, 'CIVIC_PUBLIC_READ', { claims });
}

export function getClaim(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  claimId: string,
  query: Readonly<Record<string, string>>,
): CivicResponseEnvelope<unknown> {
  assertNoI4QueryParams(query);
  assertAccess(auth, 'CIVIC_PUBLIC_READ');
  const asOf = parseAsOf(query.asOf, CIVIC_API_DEFAULT_AS_OF);
  const row = deps.runtime.listClaims().find((item) => item.claimId === claimId);
  if (!row) {
    throw new CivicPlatformApiError({ code: 'NOT_FOUND', message: 'claim not found', httpStatus: 404 });
  }
  return respond(deps, auth, asOf, 'CIVIC_PUBLIC_READ', {
    claimId: row.claimId,
    subjectId: row.subjectId,
    kind: row.kind,
    recordDigest: row.recordDigest,
    recordedAtUtc: row.recordedAtUtc,
  });
}

export function getClaimDossier(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  claimId: string,
  query: Readonly<Record<string, string>>,
): CivicResponseEnvelope<unknown> {
  assertNoI4QueryParams(query);
  assertAccess(auth, 'CIVIC_PUBLIC_READ');
  const asOf = parseAsOf(query.asOf, CIVIC_API_DEFAULT_AS_OF);
  const row = deps.runtime.listClaims().find((item) => item.claimId === claimId);
  if (!row) {
    throw new CivicPlatformApiError({ code: 'NOT_FOUND', message: 'claim not found', httpStatus: 404 });
  }
  const dossier = presentClaimDossier({
    context: {
      claim: {
        claimId: row.claimId as never,
        status: 'PROPOSED',
        statusHistory: Object.freeze([
          Object.freeze({ status: 'PROPOSED' as const, recordedAt: asOf, gateDecisionRef: null }),
        ]),
      },
      subjectKind: 'INSTITUTION',
      subjectId: row.subjectId,
      proposalRecordedAt: asUtcInstant(row.recordedAtUtc),
    },
    rebuttals: Object.freeze([]),
    thirdPartyChallenges: Object.freeze([]),
  });
  return respond(deps, auth, asOf, 'CIVIC_PUBLIC_READ', dossier);
}

export function getGraphSnapshot(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  query: Readonly<Record<string, string>>,
): CivicResponseEnvelope<unknown> {
  assertNoI4QueryParams(query);
  assertAccess(auth, 'CIVIC_PUBLIC_READ');
  const mode = (query.mode === 'asKnown' || query.mode === 'validAt' ? query.mode : 'asPublished') as 'asKnown' | 'asPublished' | 'validAt';
  const asOf = parseAsOf(query.asOf, CIVIC_API_DEFAULT_AS_OF);
  const snapshot = deps.runtime.graphSnapshot(mode, asOf);
  return respond(deps, auth, asOf, 'CIVIC_PUBLIC_READ', {
    mode: snapshot.mode,
    at: snapshot.at,
    digest: snapshot.digest,
    nodeCount: snapshot.nodes.length,
    edgeCount: snapshot.edges.length,
  });
}

export function listSources(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  query: Readonly<Record<string, string>>,
): CivicResponseEnvelope<unknown> {
  assertNoI4QueryParams(query);
  assertAccess(auth, 'CIVIC_PUBLIC_READ');
  const asOf = parseAsOf(query.asOf, CIVIC_API_DEFAULT_AS_OF);
  const sources = wave4SourceAdmissions().map((row) =>
    Object.freeze({
      sourceId: row.sourceId,
      family: row.family,
      jurisdictionId: row.jurisdictionId,
      legalReviewState: row.legalReviewState,
    }),
  );
  return respond(deps, auth, asOf, 'CIVIC_PUBLIC_READ', { sources });
}

export function listSourceVersions(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  sourceId: string,
  query: Readonly<Record<string, string>>,
): CivicResponseEnvelope<unknown> {
  assertNoI4QueryParams(query);
  assertAccess(auth, 'CIVIC_PUBLIC_READ');
  const asOf = parseAsOf(query.asOf, CIVIC_API_DEFAULT_AS_OF);
  const known = wave4SourceAdmissions().some((row) => row.sourceId === sourceId);
  if (!known) {
    throw new CivicPlatformApiError({ code: 'NOT_FOUND', message: 'source not found', httpStatus: 404 });
  }
  return respond(deps, auth, asOf, 'CIVIC_PUBLIC_READ', {
    sourceId,
    versions: Object.freeze([
      Object.freeze({
        sequence: '1',
        snapshotDigest: deps.runtime.claimPipeline.evidence.anchoredBatches[0]?.batchRoot ?? placeholderDigest(),
        fetchedAtUtc: deps.runtime.clock.now(),
      }),
    ]),
  });
}

export function listVerificationEpochs(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  query: Readonly<Record<string, string>>,
): CivicResponseEnvelope<unknown> {
  assertNoI4QueryParams(query);
  assertAccess(auth, 'CIVIC_PUBLIC_READ');
  const asOf = parseAsOf(query.asOf, CIVIC_API_DEFAULT_AS_OF);
  return respond(deps, auth, asOf, 'CIVIC_PUBLIC_READ', { epochs: deps.runtime.verificationEpochs });
}

export function getVerificationEpoch(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  epochId: string,
  query: Readonly<Record<string, string>>,
): CivicResponseEnvelope<unknown> {
  assertNoI4QueryParams(query);
  assertAccess(auth, 'CIVIC_PUBLIC_READ');
  const asOf = parseAsOf(query.asOf, CIVIC_API_DEFAULT_AS_OF);
  const epoch = deps.runtime.verificationEpochs.find((row) => row.epochId === epochId);
  if (!epoch) {
    throw new CivicPlatformApiError({ code: 'NOT_FOUND', message: 'epoch not found', httpStatus: 404 });
  }
  return respond(deps, auth, asOf, 'CIVIC_PUBLIC_READ', epoch);
}

export function listMeasuresForSubject(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  subjectId: string,
  query: Readonly<Record<string, string>>,
): CivicResponseEnvelope<unknown> {
  assertNoI4QueryParams(query);
  assertAccess(auth, 'CIVIC_PAID_DATA');
  if (deps.environment !== 'simulation' && deps.environment !== 'sandbox') {
    throw new CivicPlatformApiError({
      code: 'PUBLICATION_DISABLED',
      message: 'measure endpoints are limited to simulation or sandbox until board publication',
      httpStatus: 403,
    });
  }
  const asOf = parseAsOf(query.asOf, CIVIC_API_DEFAULT_AS_OF);
  const view = deps.runtime.subjectMeasureViewAt(subjectId, asOf);
  return respond(deps, auth, asOf, 'CIVIC_PAID_DATA', view);
}

export function getLensCatalog(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  query: Readonly<Record<string, string>>,
): CivicResponseEnvelope<unknown> {
  assertNoI4QueryParams(query);
  assertAccess(auth, 'CIVIC_PUBLIC_READ');
  const asOf = parseAsOf(query.asOf, CIVIC_API_DEFAULT_AS_OF);
  const catalog = deps.runtime.lensCatalogAt(asOf);
  return respond(deps, auth, asOf, 'CIVIC_PUBLIC_READ', catalog);
}

export function getBoardDecisions(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  query: Readonly<Record<string, string>>,
): CivicResponseEnvelope<unknown> {
  assertNoI4QueryParams(query);
  assertAccess(auth, 'CIVIC_PUBLIC_READ');
  const asOf = parseAsOf(query.asOf, CIVIC_API_DEFAULT_AS_OF);
  const log = deps.runtime.boardDecisionsAt(asOf);
  return respond(deps, auth, asOf, 'CIVIC_PUBLIC_READ', log);
}

export function postInstitutionalRebuttal(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  body: unknown,
): CivicResponseEnvelope<unknown> {
  assertAccess(auth, 'CIVIC_INSTITUTION_WRITE');
  const input = body as {
    rebuttalId?: string;
    claimId?: string;
    subjectId?: string;
    statementUtf8?: string;
  };
  if (!input.rebuttalId || !input.claimId || !input.subjectId || !input.statementUtf8) {
    throw new CivicPlatformApiError({ code: 'VALIDATION_FAILED', message: 'missing rebuttal fields', httpStatus: 400 });
  }
  const claim = deps.runtime.listClaims().find((row) => row.claimId === input.claimId);
  if (!claim) {
    throw new CivicPlatformApiError({ code: 'NOT_FOUND', message: 'claim not found', httpStatus: 404 });
  }
  const filedAt = deps.runtime.clock.now();
  const dossier = presentClaimDossier({
    context: {
      claim: {
        claimId: claim.claimId as never,
        status: 'CORROBORATED',
        statusHistory: Object.freeze([
          Object.freeze({ status: 'CORROBORATED' as const, recordedAt: filedAt, gateDecisionRef: null }),
        ]),
      },
      subjectKind: 'INSTITUTION',
      subjectId: claim.subjectId,
      proposalRecordedAt: asUtcInstant(claim.recordedAtUtc),
    },
    rebuttals: Object.freeze([]),
    thirdPartyChallenges: Object.freeze([]),
  });
  const authPort: InstitutionalAuthPort = {
    verifyInstitutionalChannel: (proof) => proof.subjectId === input.subjectId,
  };
  const filed = fileInstitutionalRebuttal({
    rebuttalId: input.rebuttalId,
    dossier,
    subjectId: input.subjectId,
    statementUtf8: new TextEncoder().encode(input.statementUtf8),
    citations: [
      Object.freeze({
        kind: 'CANONICAL_BYTE_SPAN' as const,
        snapshotDigest: placeholderDigest(),
        byteSpan: Object.freeze({ offset: 0n, length: 32n }),
      }),
    ],
    filedAtUtc: filedAt,
    auth: authPort,
    authProof: {
      subjectId: input.subjectId,
      channelId: 'civic.api.institutional.simulated',
      authenticatedAt: filedAt,
    },
  });
  if (!filed.ok) {
    throw new CivicPlatformApiError({
      code: 'VALIDATION_FAILED',
      message: filed.error.message,
      httpStatus: 400,
    });
  }
  return respond(deps, auth, filedAt, 'CIVIC_INSTITUTION_WRITE', {
    claimId: filed.value.event.claimId,
    rebuttalId: filed.value.event.rebuttalId,
    rebuttalAnchorDigest: filed.value.event.rebuttalAnchorDigest,
    status: filed.value.claim.status,
  });
}

export function requestParticipationToken(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  body: unknown,
): CivicResponseEnvelope<unknown> {
  assertAccess(auth, 'CIVIC_VERIFIER');
  const input = body as { epochId?: string; epochPseudonym?: string };
  if (!input.epochId || !input.epochPseudonym) {
    throw new CivicPlatformApiError({ code: 'VALIDATION_FAILED', message: 'epochId and epochPseudonym required', httpStatus: 400 });
  }
  return respond(deps, auth, deps.runtime.clock.now(), 'CIVIC_VERIFIER', {
    epochId: input.epochId,
    epochPseudonym: input.epochPseudonym,
    tokenStatus: 'FIXTURE_PENDING_BLIND_ISSUANCE',
    legalReviewState: 'RESEARCH_REQUIRED',
  });
}

export async function postBallotCommit(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  body: unknown,
): Promise<CivicResponseEnvelope<unknown>> {
  assertAccess(auth, 'CIVIC_VERIFIER');
  const input = body as BallotPlaintext;
  if (!input?.claimId || !input.epoch || !input.epochPseudonym || !input.nullifier || input.salt === undefined) {
    throw new CivicPlatformApiError({ code: 'VALIDATION_FAILED', message: 'ballot plaintext fields required', httpStatus: 400 });
  }
  const submission = ballotCommitmentSubmission(input);
  await commitBallot({
    submission,
    nowUtc: deps.runtime.clock.now(),
    window: deps.runtime.ballotWindow,
    assignment: deps.runtime.ballotAssignment,
    store: deps.runtime.ballotStore,
  }).catch(() => {
    throw new CivicPlatformApiError({ code: 'VALIDATION_FAILED', message: 'ballot commit rejected in fixture window', httpStatus: 400 });
  });
  return respond(deps, auth, asUtcInstant(deps.runtime.clock.now()), 'CIVIC_VERIFIER', {
    committed: true,
    nullifier: submission.nullifier,
    epochPseudonym: submission.epochPseudonym,
  });
}

export async function postBallotReveal(
  deps: CivicHandlerDeps,
  auth: CivicApiAuthContext,
  body: unknown,
): Promise<CivicResponseEnvelope<unknown>> {
  assertAccess(auth, 'CIVIC_VERIFIER');
  const ballot = body as BallotPlaintext;
  const revealed = await revealBallot({
    ballot,
    nowUtc: deps.runtime.clock.now(),
    window: deps.runtime.ballotWindow,
    store: deps.runtime.ballotStore,
  }).catch(() => {
    throw new CivicPlatformApiError({ code: 'VALIDATION_FAILED', message: 'ballot reveal rejected', httpStatus: 400 });
  });
  return respond(deps, auth, asUtcInstant(deps.runtime.clock.now()), 'CIVIC_VERIFIER', {
    outcome: revealed.outcome,
    claimId: revealed.claimId,
    nullifier: revealed.nullifier,
  });
}

export function civicEventsSseFixture(deps: CivicHandlerDeps): string {
  const event = {
    schema: 'sunrey.civic.platform_event.v1',
    type: 'CivicFixtureHeartbeat',
    at: deps.runtime.clock.now(),
  };
  return `event: civic\ndata: ${JSON.stringify(event)}\n\n`;
}

export function measurePreviewForExplorer(
  deps: CivicHandlerDeps,
  subjectId: string,
  at: UtcInstant,
): Readonly<{ readonly subjectId: string; readonly rows: readonly unknown[] }> {
  const view = deps.runtime.subjectMeasureViewAt(subjectId, at) as {
    readonly lenses: readonly {
      readonly lensId: string;
      readonly outcome: string;
      readonly coverageKappaPpm: bigint;
      readonly resultDigest: string;
    }[];
  };
  return Object.freeze({
    subjectId,
    rows: view.lenses.map((row) =>
      Object.freeze({
        lensId: row.lensId,
        outcome: row.outcome,
        coverageKappaPpm: decimalStringFromQ32(row.coverageKappaPpm),
        resultDigest: row.resultDigest,
      }),
    ),
  });
}

function placeholderDigest(): string {
  return 'aa'.repeat(32);
}

/** Fixture pseudonym helper for verifier integration tests (never log person identifiers). */
export function fixtureEpochPseudonym(label: string, epochId: string): string {
  return epochPseudonym(verifierPseudonymFromSecret(new Uint8Array(32).fill(label.charCodeAt(0) % 255)), epochId);
}

export function fixtureBallotPlaintext(claimId: string, epoch: string, psi: string, salt: string): BallotPlaintext {
  return Object.freeze({
    claimId,
    epoch,
    epochPseudonym: psi,
    nullifier: claimNullifier(psi, claimId, epoch),
    rating: 4294967296n,
    p: 2147483648n,
    salt,
  });
}