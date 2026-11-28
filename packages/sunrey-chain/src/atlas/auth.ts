/**
 * Institution-facing authentication abstractions. Credentials are references only.
 */

import { hmacSha256Hex } from '../../../security/src/hmac.ts';
import type { SecretProvider, SecretReference } from '../../../security/src/secrets.ts';
import { secretRef } from '../../../security/src/secrets.ts';

export const INSTITUTION_AUTH_MECHANISMS = [
  'NONE',
  'API_KEY',
  'OAUTH_CLIENT_CREDENTIALS',
  'MTLS',
  'SIGNED_MESSAGE',
] as const;
export type InstitutionAuthMechanism = (typeof INSTITUTION_AUTH_MECHANISMS)[number];

export type InstitutionAuthConfiguration = {
  readonly institutionId: string;
  readonly mechanism: InstitutionAuthMechanism;
  readonly credentialRef: SecretReference | null;
  readonly signingKeyRef: SecretReference | null;
  readonly keyVersion: string;
  readonly rotationDueAtUtc: string | null;
};

export type InstitutionAuthenticator = {
  readonly institutionId: string;
  resolve(configuration: InstitutionAuthConfiguration): { readonly ok: true } | { readonly ok: false; readonly reason: string };
  signPayload(configuration: InstitutionAuthConfiguration, payload: string): string;
};

export function assertInstitutionAuthHasNoPlaintext(configuration: InstitutionAuthConfiguration): void {
  for (const key of ['password', 'secret', 'apiKey', 'token'] as const) {
    if (key in (configuration as unknown as Record<string, unknown>)) {
      throw new TypeError('plaintext institution credentials are forbidden');
    }
  }
}

export function institutionAuthConfig(input: {
  readonly institutionId: string;
  readonly mechanism: InstitutionAuthMechanism;
  readonly credentialRef: SecretReference | null;
  readonly signingKeyRef?: SecretReference | null;
  readonly keyVersion?: string;
  readonly rotationDueAtUtc?: string | null;
}): InstitutionAuthConfiguration {
  const config: InstitutionAuthConfiguration = Object.freeze({
    institutionId: input.institutionId,
    mechanism: input.mechanism,
    credentialRef: input.credentialRef,
    signingKeyRef: input.signingKeyRef ?? null,
    keyVersion: input.keyVersion ?? '1',
    rotationDueAtUtc: input.rotationDueAtUtc ?? null,
  });
  if (config.mechanism !== 'NONE' && !config.credentialRef) {
    throw new TypeError('institution auth requires a SecretReference when mechanism is not NONE');
  }
  assertInstitutionAuthHasNoPlaintext(config);
  return config;
}

export function rotateInstitutionCredential(
  config: InstitutionAuthConfiguration,
  nextCredentialRef: SecretReference,
  nextKeyVersion: string,
): InstitutionAuthConfiguration {
  if (nextCredentialRef.href === config.credentialRef?.href) {
    throw new TypeError('credential rotation must use a distinct SecretReference');
  }
  return institutionAuthConfig({
    institutionId: config.institutionId,
    mechanism: config.mechanism,
    credentialRef: nextCredentialRef,
    signingKeyRef: config.signingKeyRef,
    keyVersion: nextKeyVersion,
    rotationDueAtUtc: null,
  });
}

export class SimulationInstitutionAuthenticator implements InstitutionAuthenticator {
  readonly institutionId: string;
  private readonly secrets: SecretProvider;

  constructor(institutionId: string, secrets: SecretProvider) {
    this.institutionId = institutionId;
    this.secrets = secrets;
  }

  resolve(configuration: InstitutionAuthConfiguration): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
    if (configuration.institutionId !== this.institutionId) {
      return { ok: false, reason: 'institution_mismatch' };
    }
    if (configuration.mechanism === 'NONE') {
      return { ok: true };
    }
    if (!configuration.credentialRef) {
      return { ok: false, reason: 'missing_secret_reference' };
    }
    const resolved = this.secrets.resolve(configuration.credentialRef);
    if (!resolved.ok) {
      return { ok: false, reason: 'secret_unresolved' };
    }
    return { ok: true };
  }

  signPayload(configuration: InstitutionAuthConfiguration, payload: string): string {
    const keyRef =
      configuration.signingKeyRef ?? secretRef('simulation', `atlas-webhook/${configuration.institutionId}`);
    const resolved = this.secrets.resolve(keyRef);
    const key = resolved.ok ? resolved.value.reveal() : `simulation-atlas-${configuration.institutionId}`;
    return hmacSha256Hex(key, payload);
  }
}