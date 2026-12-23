/**
 * SkyRey Wave 9 civic platform HTTP routes (fixture-backed, simulation only).
 */

import {
  CIVIC_PLATFORM_OPERATIONS,
  CivicApiError,
  dispatchCivicHttp,
  type CivicApiRuntime,
  type CivicHandlerDeps,
} from '@solstice/civic-integrity/api';
import { createCivicApiRuntimeReady } from '@solstice/civic-integrity/civic-platform-fixture';
import { PlatformApiError, type ApiErrorCode } from './errors.ts';
import type { CivicApiErrorCode } from '@solstice/civic-integrity/api';
import type { RouteDefinition } from './http.ts';

export type CivicPlatformRouteDeps = Readonly<{
  readonly environment: 'simulation' | 'sandbox' | 'production';
  readonly deploymentTier: string;
}>;

let sharedRuntime: Promise<CivicApiRuntime> | null = null;

function runtimePromise(): Promise<CivicApiRuntime> {
  sharedRuntime ??= createCivicApiRuntimeReady();
  return sharedRuntime;
}

function handlerDeps(runtime: CivicApiRuntime, deps: CivicPlatformRouteDeps): CivicHandlerDeps {
  return Object.freeze({
    runtime,
    environment: deps.environment,
    deploymentTier: deps.deploymentTier,
  });
}

function platformCodeForCivic(code: CivicApiErrorCode): ApiErrorCode {
  switch (code) {
    case 'ACCESS_DENIED':
      return 'AUTHORIZATION_DENIED';
    case 'LICENSE_REQUIRED':
      return 'REGULATED_FEATURE_DISABLED';
    case 'PUBLICATION_DISABLED':
      return 'SANDBOX_ONLY';
    case 'I4_FORBIDDEN_QUERY':
      return 'POLICY_DENIED';
    case 'NOT_FOUND':
      return 'NOT_FOUND';
    case 'VALIDATION_FAILED':
      return 'VALIDATION_FAILED';
    default: {
      const exhaustive: never = code;
      return exhaustive;
    }
  }
}

function mapCivicError(error: unknown): never {
  if (error instanceof CivicApiError) {
    const code = platformCodeForCivic(error.code);
    throw new PlatformApiError({
      code,
      message: error.message,
      category:
        code === 'AUTHORIZATION_DENIED' || code === 'REGULATED_FEATURE_DISABLED'
          ? 'AUTHORIZATION'
          : code === 'POLICY_DENIED' || code === 'SANDBOX_ONLY'
            ? 'POLICY'
            : 'VALIDATION',
      retryable: error.retryable,
      httpStatus: error.httpStatus,
    });
  }
  throw error;
}

export function createCivicPlatformRoutes(deps: CivicPlatformRouteDeps): readonly RouteDefinition[] {
  const routes: RouteDefinition[] = [];

  for (const operation of CIVIC_PLATFORM_OPERATIONS) {
    const endpointClass = operation.path.startsWith('/api/v1/civic-verifier/')
      ? ('civic-verifier' as const)
      : operation.accessClass === 'CIVIC_INSTITUTION_WRITE'
        ? ('sensitive' as const)
        : ('public' as const);

    routes.push({
      method: operation.method,
      path: operation.path,
      endpointClass,
      requiresIdempotency: operation.method === 'POST',
      handler: async ({ params, query, headers, body }) => {
        try {
          const runtime = await runtimePromise();
          const path = operation.path.replace(/\{([^}]+)\}/g, (_, key: string) => encodeURIComponent(params[key] ?? ''));
          const response = await dispatchCivicHttp(handlerDeps(runtime, deps), {
            method: operation.method,
            path,
            query,
            headers,
            body,
          });
          if (response.rawBody !== undefined) {
            return {
              status: response.status,
              body: response.body,
              rawBody: response.rawBody,
              contentType: response.contentType ?? 'text/event-stream',
            };
          }
          return { status: response.status, body: response.body };
        } catch (error) {
          mapCivicError(error);
        }
      },
    });
  }

  return Object.freeze(routes);
}