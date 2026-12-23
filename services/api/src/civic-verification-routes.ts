/**
 * P9.5 — Civic Proof-of-Bridged-Verification HTTP surface (`/v1/verification/*`, VERIFIER class).
 */

import { asUtcInstant } from '@solstice/domain';
import {
  CIVIC_VERIFIER_API_MIN_LATENCY_MS,
  assertI3Clean,
  padCivicWave9JsonBody,
  handleCommitBallot,
  handleGetAssignments,
  handleGetEpochStatus,
  handleGoldFeedback,
  handleRedeemParticipationToken,
  handleRevealBallot,
  handleVoucherRequest,
  type CivicVerificationApiRuntime,
  type CivicVerificationHandlerResult,
} from '@solstice/civic-integrity/api';

import { VERIFIER_ENDPOINT_CLASS, VERIFIER_RESPONSE_HEADERS, verifierCorsHeaders } from './civic/verifier-privacy.ts';
import { simulationCivicVerificationRuntime } from './civic-verification-bootstrap.ts';
import type { RouteDefinition, HandlerResult } from './http.ts';
import type { CorsDecision } from './cors.ts';

export type CivicVerificationRoutesOptions = Readonly<{
  readonly runtime?: CivicVerificationApiRuntime | (() => Promise<CivicVerificationApiRuntime>);
  readonly cors?: CorsDecision;
}>;

async function runtime(deps: CivicVerificationRoutesOptions): Promise<CivicVerificationApiRuntime> {
  if (deps.runtime) {
    return typeof deps.runtime === 'function' ? deps.runtime() : deps.runtime;
  }
  return simulationCivicVerificationRuntime();
}

async function withLatency<T>(fn: () => Promise<CivicVerificationHandlerResult<T>>): Promise<CivicVerificationHandlerResult<T>> {
  const start = Date.now();
  const result = await fn();
  const elapsed = Date.now() - start;
  const wait = CIVIC_VERIFIER_API_MIN_LATENCY_MS - elapsed;
  if (wait > 0) {
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
  return result;
}

function toHandlerResult<T>(
  handled: CivicVerificationHandlerResult<T>,
  cors: CorsDecision | undefined,
): HandlerResult {
  const body = handled.envelope;
  assertI3Clean(body);
  const json = padCivicWave9JsonBody(JSON.stringify(body));
  const parsed = JSON.parse(json) as unknown;
  const extra = {
    ...VERIFIER_RESPONSE_HEADERS,
    ...(cors?.allowOrigin ? verifierCorsHeaders(cors.allowOrigin) : {}),
  };
  return {
    status: handled.httpStatus,
    body: parsed,
    extraHeaders: extra,
  };
}

export function createCivicVerificationRoutes(options: CivicVerificationRoutesOptions = {}): readonly RouteDefinition[] {
  const routes: RouteDefinition[] = [
    {
      method: 'POST',
      path: '/v1/verification/tokens/redeem',
      endpointClass: VERIFIER_ENDPOINT_CLASS,
      requiresIdempotency: false,
      handler: async ({ body }) => {
        const nowUtc = asUtcInstant(new Date().toISOString());
        const rt = await runtime(options);
        const handled = await withLatency(() =>
          handleRedeemParticipationToken({
            runtime: rt,
            body: body as never,
            nowUtc,
          }),
        );
        return toHandlerResult(handled, options.cors);
      },
    },
    {
      method: 'GET',
      path: '/v1/verification/assignments',
      endpointClass: VERIFIER_ENDPOINT_CLASS,
      requiresIdempotency: false,
      handler: async ({ headers }) => {
        const nowUtc = asUtcInstant(new Date().toISOString());
        const rt = await runtime(options);
        const handled = await withLatency(() =>
          handleGetAssignments({
            runtime: rt,
            authorization: headers.authorization ?? headers.Authorization,
            nowUtc,
          }),
        );
        return toHandlerResult(handled, options.cors);
      },
    },
    {
      method: 'POST',
      path: '/v1/verification/ballots/commit',
      endpointClass: VERIFIER_ENDPOINT_CLASS,
      requiresIdempotency: false,
      handler: async ({ body, headers }) => {
        const nowUtc = asUtcInstant(new Date().toISOString());
        const rt = await runtime(options);
        const handled = await withLatency(() =>
          handleCommitBallot({
            runtime: rt,
            authorization: headers.authorization ?? headers.Authorization,
            submission: body as never,
            nowUtc,
          }),
        );
        return toHandlerResult(handled, options.cors);
      },
    },
    {
      method: 'POST',
      path: '/v1/verification/ballots/reveal',
      endpointClass: VERIFIER_ENDPOINT_CLASS,
      requiresIdempotency: false,
      handler: async ({ body, headers }) => {
        const nowUtc = asUtcInstant(new Date().toISOString());
        const rt = await runtime(options);
        const handled = await withLatency(() =>
          handleRevealBallot({
            runtime: rt,
            authorization: headers.authorization ?? headers.Authorization,
            ballot: body as never,
            nowUtc,
          }),
        );
        return toHandlerResult(handled, options.cors);
      },
    },
    {
      method: 'GET',
      path: '/v1/verification/gold-feedback',
      endpointClass: VERIFIER_ENDPOINT_CLASS,
      requiresIdempotency: false,
      handler: async ({ headers }) => {
        const nowUtc = asUtcInstant(new Date().toISOString());
        const rt = await runtime(options);
        const handled = await withLatency(() =>
          handleGoldFeedback({
            runtime: rt,
            authorization: headers.authorization ?? headers.Authorization,
            nowUtc,
          }),
        );
        return toHandlerResult(handled, options.cors);
      },
    },
    {
      method: 'POST',
      path: '/v1/verification/vouchers/request',
      endpointClass: VERIFIER_ENDPOINT_CLASS,
      requiresIdempotency: false,
      handler: async ({ body, headers }) => {
        const nowUtc = asUtcInstant(new Date().toISOString());
        const rt = await runtime(options);
        const handled = await withLatency(() =>
          handleVoucherRequest({
            runtime: rt,
            authorization: headers.authorization ?? headers.Authorization,
            body: body as never,
            nowUtc,
          }),
        );
        return toHandlerResult(handled, options.cors);
      },
    },
    {
      method: 'GET',
      path: '/v1/verification/epochs/:epoch',
      endpointClass: VERIFIER_ENDPOINT_CLASS,
      requiresIdempotency: false,
      handler: async ({ params }) => {
        const nowUtc = asUtcInstant(new Date().toISOString());
        const rt = await runtime(options);
        const handled = await withLatency(() =>
          handleGetEpochStatus({
            runtime: rt,
            epochId: params.epoch ?? '',
            nowUtc,
          }),
        );
        return toHandlerResult(handled, options.cors);
      },
    },
  ];
  return Object.freeze(routes);
}

export const CIVIC_VERIFICATION_ROUTE_OPERATIONS = Object.freeze(
  routesManifest(),
);

function routesManifest(): readonly Readonly<{ readonly method: string; readonly path: string; readonly operationId: string }>[] {
  return Object.freeze([
    { method: 'POST', path: '/v1/verification/tokens/redeem', operationId: 'post_v1_verification_tokens_redeem' },
    { method: 'GET', path: '/v1/verification/assignments', operationId: 'get_v1_verification_assignments' },
    { method: 'POST', path: '/v1/verification/ballots/commit', operationId: 'post_v1_verification_ballots_commit' },
    { method: 'POST', path: '/v1/verification/ballots/reveal', operationId: 'post_v1_verification_ballots_reveal' },
    { method: 'GET', path: '/v1/verification/gold-feedback', operationId: 'get_v1_verification_gold_feedback' },
    { method: 'POST', path: '/v1/verification/vouchers/request', operationId: 'post_v1_verification_vouchers_request' },
    { method: 'GET', path: '/v1/verification/epochs/{epoch}', operationId: 'get_v1_verification_epochs_epoch' },
  ]);
}