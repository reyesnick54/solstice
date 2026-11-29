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

function requireInboxOwner(ownerIdentityRef: string, userId: string): void {
  if (ownerIdentityRef !== userId) {
    throw new PlatformApiError({
      code: 'AUTHORIZATION_DENIED',
      message: 'inbox belongs to another identity',
      category: 'AUTHORIZATION',
      retryable: false,
      httpStatus: 403,
    });
  }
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
        const inboxId = payload.inboxId ?? `inbox:${userId}`;
        const existing = globalService.getInbox(inboxId);
        if (existing) {
          requireInboxOwner(existing.ownerIdentityRef, userId);
          throw new PlatformApiError({
            code: 'CONFLICT',
            message: 'inbox already exists',
            category: 'CONFLICT',
            retryable: false,
            httpStatus: 409,
          });
        }
        const result = globalService.createInbox({
          inboxId,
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
        const userId = requireSession(ctx);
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
        requireInboxOwner(inbox.ownerIdentityRef, userId);
        return { status: 200, body: { inbox } };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/nexus/inbox/:inboxId/sync',
      endpointClass: 'sensitive',
      requiresIdempotency: true,
      handler: async ({ params, body, ctx }) => {
        const userId = requireSession(ctx);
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
        requireInboxOwner(inbox.ownerIdentityRef, userId);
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