import type { CivicAccessClass } from './access.ts';

export type CivicPlatformOperation = Readonly<{
  readonly method: 'GET' | 'POST';
  readonly path: string;
  readonly operationId: string;
  readonly accessClass: CivicAccessClass;
}>;

export const CIVIC_PLATFORM_OPERATIONS = Object.freeze([
  Object.freeze({
    method: 'GET',
    path: '/api/v1/civic/meta',
    operationId: 'getCivicMeta',
    accessClass: 'CIVIC_PUBLIC_READ',
  }),
  Object.freeze({
    method: 'GET',
    path: '/api/v1/civic/subjects',
    operationId: 'listCivicSubjects',
    accessClass: 'CIVIC_PUBLIC_READ',
  }),
  Object.freeze({
    method: 'GET',
    path: '/api/v1/civic/subjects/{subjectId}',
    operationId: 'getCivicSubject',
    accessClass: 'CIVIC_PUBLIC_READ',
  }),
  Object.freeze({
    method: 'GET',
    path: '/api/v1/civic/claims',
    operationId: 'listCivicClaims',
    accessClass: 'CIVIC_PUBLIC_READ',
  }),
  Object.freeze({
    method: 'GET',
    path: '/api/v1/civic/claims/{claimId}',
    operationId: 'getCivicClaim',
    accessClass: 'CIVIC_PUBLIC_READ',
  }),
  Object.freeze({
    method: 'GET',
    path: '/api/v1/civic/claims/{claimId}/dossier',
    operationId: 'getCivicClaimDossier',
    accessClass: 'CIVIC_PUBLIC_READ',
  }),
  Object.freeze({
    method: 'GET',
    path: '/api/v1/civic/graph/snapshot',
    operationId: 'getCivicGraphSnapshot',
    accessClass: 'CIVIC_PUBLIC_READ',
  }),
  Object.freeze({
    method: 'GET',
    path: '/api/v1/civic/sources',
    operationId: 'listCivicSources',
    accessClass: 'CIVIC_PUBLIC_READ',
  }),
  Object.freeze({
    method: 'GET',
    path: '/api/v1/civic/sources/{sourceId}/versions',
    operationId: 'listCivicSourceVersions',
    accessClass: 'CIVIC_PUBLIC_READ',
  }),
  Object.freeze({
    method: 'GET',
    path: '/api/v1/civic/verification/epochs',
    operationId: 'listCivicVerificationEpochs',
    accessClass: 'CIVIC_PUBLIC_READ',
  }),
  Object.freeze({
    method: 'GET',
    path: '/api/v1/civic/verification/epochs/{epochId}',
    operationId: 'getCivicVerificationEpoch',
    accessClass: 'CIVIC_PUBLIC_READ',
  }),
  Object.freeze({
    method: 'GET',
    path: '/api/v1/civic/subjects/{subjectId}/measures',
    operationId: 'listCivicMeasuresForSubject',
    accessClass: 'CIVIC_PAID_DATA',
  }),
  Object.freeze({
    method: 'GET',
    path: '/api/v1/civic/lenses',
    operationId: 'getCivicLensCatalog',
    accessClass: 'CIVIC_PUBLIC_READ',
  }),
  Object.freeze({
    method: 'GET',
    path: '/api/v1/civic/board/decisions',
    operationId: 'getCivicBoardDecisions',
    accessClass: 'CIVIC_PUBLIC_READ',
  }),
  Object.freeze({
    method: 'POST',
    path: '/api/v1/civic/rebuttals',
    operationId: 'postCivicInstitutionalRebuttal',
    accessClass: 'CIVIC_INSTITUTION_WRITE',
  }),
  Object.freeze({
    method: 'GET',
    path: '/api/v1/civic/events',
    operationId: 'streamCivicEvents',
    accessClass: 'CIVIC_PUBLIC_READ',
  }),
  Object.freeze({
    method: 'POST',
    path: '/api/v1/civic-verifier/participation-tokens/request',
    operationId: 'requestVerifierParticipationToken',
    accessClass: 'CIVIC_VERIFIER',
  }),
  Object.freeze({
    method: 'POST',
    path: '/api/v1/civic-verifier/ballots/commit',
    operationId: 'commitVerifierBallot',
    accessClass: 'CIVIC_VERIFIER',
  }),
  Object.freeze({
    method: 'POST',
    path: '/api/v1/civic-verifier/ballots/reveal',
    operationId: 'revealVerifierBallot',
    accessClass: 'CIVIC_VERIFIER',
  }),
] as const satisfies readonly CivicPlatformOperation[]);

export const CIVIC_VERIFIER_OPERATIONS = CIVIC_PLATFORM_OPERATIONS.filter((op) =>
  op.path.startsWith('/api/v1/civic-verifier/'),
);