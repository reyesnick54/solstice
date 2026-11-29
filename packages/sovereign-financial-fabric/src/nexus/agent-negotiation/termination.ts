import type { StructuredNegotiationSession } from './types.ts';
import { advanceNegotiationLifecycle } from './session.ts';

export function terminateNegotiationByPrincipal(
  session: StructuredNegotiationSession,
  principalRef: string,
): { readonly ok: boolean; readonly session: StructuredNegotiationSession; readonly code: string | null } {
  if (!session.controllingPrincipalRefs.includes(principalRef)) {
    return Object.freeze({
      ok: false,
      session,
      code: 'PRINCIPAL_NOT_AUTHORIZED',
    });
  }
  return Object.freeze({
    ok: true,
    session: advanceNegotiationLifecycle(session, 'REVOKED'),
    code: null,
  });
}

export function detectInfiniteNegotiationLoop(session: StructuredNegotiationSession): boolean {
  return session.roundCount >= session.maxNegotiationRounds;
}