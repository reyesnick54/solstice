import type { ParticipationTokenV1 } from '@solstice/civic-integrity/privacy';
import {
  createSkyreyVerificationFixtureContext,
  handleSkyreyVerificationCommitBallot,
  handleRegisterVerifier,
  handleSkyreyVerificationRevealBallot,
  type CommitBallotRequest,
  type RegisterVerifierRequest,
  type RevealBallotRequest,
} from '@solstice/civic-integrity/api';

import type { RouteDefinition } from './http.ts';

const fixture = createSkyreyVerificationFixtureContext();

function bodyRecord(raw: unknown): Record<string, unknown> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  return raw as Record<string, unknown>;
}

export const SKYREY_VERIFICATION_ROUTE_SPECS = Object.freeze([
  'POST /api/v1/skyrey/verification/epochs/:epochId/register',
  'POST /api/v1/skyrey/verification/epochs/:epochId/ballots/commit',
  'POST /api/v1/skyrey/verification/epochs/:epochId/ballots/reveal',
] as const);

export function createSkyreyVerificationRoutes(): readonly RouteDefinition[] {
  return [
    {
      method: 'POST',
      path: '/api/v1/skyrey/verification/epochs/:epochId/register',
      endpointClass: 'test',
      requiresIdempotency: true,
      handler: async ({ params, body }) => {
        const record = bodyRecord(body);
        const request: RegisterVerifierRequest = Object.freeze({
          epochId: params.epochId ?? '',
          token: record.token as ParticipationTokenV1,
          recordPublicKeyHex: String(record.recordPublicKeyHex ?? ''),
          recordSignatureHex: String(record.recordSignatureHex ?? ''),
          subjectConflictIds: Array.isArray(record.subjectConflictIds)
            ? record.subjectConflictIds.map(String)
            : [],
          languages: Array.isArray(record.languages) ? record.languages.map(String) : [],
        });
        const result = await handleRegisterVerifier(fixture, request);
        fixture.refreshAssignments();
        return { status: result.ok ? result.status : result.status, body: result.ok ? result.body : result.body };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/skyrey/verification/epochs/:epochId/ballots/commit',
      endpointClass: 'test',
      requiresIdempotency: true,
      handler: async ({ params, body }) => {
        const record = bodyRecord(body);
        const submission = record.submission as CommitBallotRequest['submission'];
        const request: CommitBallotRequest = Object.freeze({
          epochId: params.epochId ?? '',
          submission,
        });
        const result = await handleSkyreyVerificationCommitBallot(fixture, request);
        return { status: result.status, body: result.ok ? result.body : result.body };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/skyrey/verification/epochs/:epochId/ballots/reveal',
      endpointClass: 'test',
      requiresIdempotency: true,
      handler: async ({ params, body }) => {
        const record = bodyRecord(body);
        const request: RevealBallotRequest = Object.freeze({
          epochId: params.epochId ?? '',
          ballot: record.ballot as RevealBallotRequest['ballot'],
        });
        const result = await handleSkyreyVerificationRevealBallot(fixture, request);
        return { status: result.status, body: result.ok ? result.body : result.body };
      },
    },
  ];
}