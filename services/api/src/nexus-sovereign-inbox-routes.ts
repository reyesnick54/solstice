/**
 * NEXUS Sovereign Inbox API (simulation). Ciphertext relay and orchestration only.
 */

import {
  SFF3_NEXUS_SOVEREIGN_INBOX_CAPABILITY,
  SovereignInboxService,
  runSovereignInboxSandboxScenarios,
} from '@solstice/sovereign-financial-fabric/nexus/sovereign-inbox';
import { PlatformApiError } from './errors.ts';
import type { RouteDefinition } from './http.ts';

const globalService = new SovereignInboxService();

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

export function createNexusSovereignInboxRoutes(): readonly RouteDefinition[] {
  return Object.freeze([
    {
      method: 'GET',
      path: '/api/v1/nexus/inbox/capabilities',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => ({
        status: 200,
        body: {
          capability: SFF3_NEXUS_SOVEREIGN_INBOX_CAPABILITY,
          financialAuthorityOutsideInbox: true,
          centrallyStoredPlaintext: false,
        },
      }),
    },
    {
      method: 'POST',
      path: '/api/v1/nexus/inbox',
      endpointClass: 'sensitive',
      requiresIdempotency: true,
      handler: async ({ body, ctx }) => {
        const userId = requireSession(ctx);
        const payload = body as {
          inboxId?: string;
          deviceRef?: string;
          environment?: string;
          verificationToken?: string;
        };
        const result = globalService.createInbox({
          inboxId: payload.inboxId ?? `inbox:${userId}`,
          ownerIdentityRef: userId,
          ownerDeviceRef: payload.deviceRef ?? `dev:${ctx.deviceId ?? 'primary'}`,
          environment: (payload.environment as 'MOBILE') ?? 'MOBILE',
          verificationToken: payload.verificationToken ?? `verified:${userId}`,
        });
        if (!result.ok) {
          throw new PlatformApiError({
            code: 'VALIDATION_FAILED',
            message: result.message,
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 400,
          });
        }
        return {
          status: 201,
          body: {
            inbox: result.value.inbox,
            deviceKeyDelivered: false,
            note: 'device key material must be returned only through authorized enrollment channels',
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/nexus/inbox/:inboxId',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async ({ params, ctx }) => {
        requireSession(ctx);
        const inboxId = params.inboxId ?? '';
        const inbox = globalService.getInbox(inboxId);
        if (!inbox) {
          throw new PlatformApiError({
            code: 'NOT_FOUND',
            message: 'inbox not found',
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 404,
          });
        }
        return { status: 200, body: { inbox } };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/nexus/inbox/:inboxId/sync',
      endpointClass: 'sensitive',
      requiresIdempotency: true,
      handler: async ({ params, body, ctx }) => {
        requireSession(ctx);
        const inboxId = params.inboxId ?? '';
        const payload = body as { deviceRef?: string; priorCheckpoint?: number };
        const result = globalService.synchronizeDevice({
          inboxId,
          deviceRef: payload.deviceRef ?? `dev:${ctx.deviceId ?? 'primary'}`,
          priorCheckpoint: payload.priorCheckpoint ?? 0,
        });
        if (!result.ok) {
          throw new PlatformApiError({
            code: 'VALIDATION_FAILED',
            message: result.message,
            category: 'VALIDATION',
            retryable: false,
            httpStatus: 400,
          });
        }
        return { status: 200, body: { delta: result.value.delta } };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/nexus/inbox/demo/scenarios',
      endpointClass: 'public',
      requiresIdempotency: false,
      handler: async () => ({
        status: 200,
        body: { scenarios: runSovereignInboxSandboxScenarios() },
      }),
    },
  ]);
}