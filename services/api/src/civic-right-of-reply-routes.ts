/**
 * P9.4 — institutional right-of-reply API (`/v1/civic/claims/:claimId/right-of-reply`).
 */

import { asUtcInstant } from '@solstice/domain';
import { handleFileInstitutionalRightOfReply } from '@solstice/civic-integrity/api';
import type { InstitutionalAuthPort } from '@solstice/civic-integrity';

import type { RouteDefinition } from './http.ts';

export type CivicRightOfReplyRoutesOptions = Readonly<{
  readonly auth?: InstitutionalAuthPort;
}>;

function defaultAuth(): InstitutionalAuthPort {
  return {
    verifyInstitutionalChannel: (proof) => proof.channelId === 'institutional.simulated',
  };
}

export function createCivicRightOfReplyRoutes(options: CivicRightOfReplyRoutesOptions = {}): readonly RouteDefinition[] {
  const auth = options.auth ?? defaultAuth();
  return Object.freeze([
    {
      method: 'POST',
      path: '/v1/civic/claims/:claimId/right-of-reply',
      endpointClass: 'sensitive',
      requiresIdempotency: true,
      handler: async ({ body, params }) => {
        const nowUtc = asUtcInstant(new Date().toISOString());
        const handled = handleFileInstitutionalRightOfReply({
          body: body as never,
          auth,
          nowUtc,
        });
        if (handled.kind === 'err') {
          return { status: handled.httpStatus, body: handled.envelope };
        }
        return { status: 200, body: handled.envelope };
      },
    },
  ]);
}