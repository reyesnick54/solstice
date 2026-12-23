import type { CivicIntegrityPermission } from './auth.ts';
import { CIVIC_INTEGRITY_PERMISSIONS, CIVIC_INTEGRITY_SCOPE_ALIASES } from './auth.ts';
import type { CivicIntegrityApiEnvelope } from './integrity-envelope.ts';
import { wrapCivicIntegritySuccess, type CivicIntegrityPlatformEnvironment } from './integrity-envelope.ts';
import type { SkyreyTradingProfile } from '../policy/facts.ts';

export type CivicIntegrityBootstrapPayload = Readonly<{
  readonly schema: 'sunrey.civic_integrity.bootstrap.v1';
  readonly permissions: readonly CivicIntegrityPermission[];
  readonly scopeAliases: Readonly<Record<string, CivicIntegrityPermission>>;
  readonly accessClasses: readonly ['PUBLIC_READ', 'DEVELOPER', 'VERIFIER'];
  readonly developerHeaders: readonly ['X-SunRey-Developer-Key', 'X-SunRey-Developer-Secret'];
  readonly exportLicenseRequired: true;
}>;

export type CivicIntegrityBootstrapRequest = Readonly<{
  readonly requestId: string;
  readonly platformEnvironment: CivicIntegrityPlatformEnvironment;
  readonly networkState: SkyreyTradingProfile;
  readonly asOf?: import('@solstice/domain').UtcInstant;
}>;

export function handleCivicIntegrityBootstrap(
  request: CivicIntegrityBootstrapRequest,
): CivicIntegrityApiEnvelope<CivicIntegrityBootstrapPayload> {
  const envelope = wrapCivicIntegritySuccess<CivicIntegrityBootstrapPayload>({
    requestId: request.requestId,
    ...(request.asOf !== undefined ? { asOf: request.asOf } : {}),
    platformEnvironment: request.platformEnvironment,
    networkState: request.networkState,
    data: Object.freeze({
      schema: 'sunrey.civic_integrity.bootstrap.v1',
      permissions: CIVIC_INTEGRITY_PERMISSIONS,
      scopeAliases: CIVIC_INTEGRITY_SCOPE_ALIASES,
      accessClasses: ['PUBLIC_READ', 'DEVELOPER', 'VERIFIER'] as const,
      developerHeaders: ['X-SunRey-Developer-Key', 'X-SunRey-Developer-Secret'] as const,
      exportLicenseRequired: true,
    }),
  });
  return envelope;
}