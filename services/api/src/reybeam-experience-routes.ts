/**
 * ReyBeam experience gateway read routes (Wave 5). Thin transport to domain read port only.
 */

import {
  REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION,
  REYBEAM_EXPERIENCE_SIM_IDENTITY,
  reybeamExperienceReadService,
  reybeamIdentityRefForPlatformUser,
  type ReyBeamExperienceReadPort,
} from '@solstice/reybeam/experience';

import { PlatformApiError } from './errors.ts';
import type { RouteDefinition } from './http.ts';

export const REYBEAM_EXPERIENCE_READ_ROUTES = Object.freeze([
  'GET /api/v1/experience/reybeam/offline-reserve/wallet',
  'GET /api/v1/experience/reybeam/mailbox',
  'GET /api/v1/experience/reybeam/threads',
  'GET /api/v1/experience/reybeam/threads/:conversationId',
  'GET /api/v1/experience/reybeam/delivery/:objectKey',
  'GET /api/v1/experience/reybeam/money-requests/inbox',
] as const);

function requireSession(ctx: { userId: string | null }): string {
  if (!ctx.userId) {
    throw new PlatformApiError({
      code: 'AUTHENTICATION_REQUIRED',
      message: 'authenticated session required',
      category: 'AUTHENTICATION',
      retryable: false,
      httpStatus: 401,
    });
  }
  return ctx.userId;
}

function resolveIdentity(userId: string, read: ReyBeamExperienceReadPort): string {
  const identityRef =
    userId === 'idn_reybeam_demo' ? REYBEAM_EXPERIENCE_SIM_IDENTITY : reybeamIdentityRefForPlatformUser(userId);
  read.ensureSimulationIdentity(identityRef);
  return identityRef;
}

function notFound(message: string): never {
  throw new PlatformApiError({
    code: 'NOT_FOUND',
    message,
    category: 'NOT_FOUND',
    retryable: false,
    httpStatus: 404,
  });
}

export function createReyBeamExperienceRoutes(
  read: ReyBeamExperienceReadPort = reybeamExperienceReadService(),
): readonly RouteDefinition[] {
  const routes: RouteDefinition[] = [
    {
      method: 'GET',
      path: '/api/v1/experience/reybeam/capabilities',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => ({
        status: 200,
        body: {
          contract_version: REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION,
          simulation_only: true,
          financial_mutation_enabled: false,
          read_routes: REYBEAM_EXPERIENCE_READ_ROUTES,
        },
      }),
    },
    {
      method: 'GET',
      path: '/api/v1/experience/reybeam/offline-reserve/wallet',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async ({ ctx }) => {
        const userId = requireSession(ctx);
        const identityRef = resolveIdentity(userId, read);
        const body = read.getOfflineReserveWalletStatus(identityRef);
        if (!body) {
          notFound('offline reserve wallet status not found');
        }
        return { status: 200, body };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/experience/reybeam/mailbox',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async ({ ctx }) => {
        const userId = requireSession(ctx);
        const identityRef = resolveIdentity(userId, read);
        const body = read.getMailbox(identityRef);
        if (!body) {
          notFound('mailbox not found');
        }
        return { status: 200, body };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/experience/reybeam/threads',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async ({ ctx }) => {
        const userId = requireSession(ctx);
        const identityRef = resolveIdentity(userId, read);
        return {
          status: 200,
          body: Object.freeze({
            contract_version: REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION,
            identity_ref: identityRef,
            threads: read.listThreads(identityRef),
          }),
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/experience/reybeam/threads/:conversationId',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async ({ ctx, params }) => {
        const userId = requireSession(ctx);
        const identityRef = resolveIdentity(userId, read);
        const conversationId = params.conversationId ?? '';
        const body = read.getThread(identityRef, conversationId);
        if (!body) {
          notFound('thread not found');
        }
        return { status: 200, body };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/experience/reybeam/delivery/:objectKey',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async ({ ctx, params }) => {
        const userId = requireSession(ctx);
        const identityRef = resolveIdentity(userId, read);
        const objectKey = decodeURIComponent(params.objectKey ?? '');
        const body = read.getDeliveryState(identityRef, objectKey);
        if (!body) {
          notFound('delivery state not found');
        }
        return { status: 200, body };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/experience/reybeam/money-requests/inbox',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async ({ ctx }) => {
        const userId = requireSession(ctx);
        const identityRef = resolveIdentity(userId, read);
        const body = read.getMoneyRequestInbox(identityRef);
        if (!body) {
          notFound('money request inbox not found');
        }
        return { status: 200, body };
      },
    },
  ];
  return Object.freeze(routes);
}