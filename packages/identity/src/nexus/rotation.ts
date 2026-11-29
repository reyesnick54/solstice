import type { UtcInstant } from '../../../domain/src/time.ts';
import type { SeiCommunicationPublicKeyRef } from './types.ts';

export function rotateCommunicationKeys(input: {
  readonly current: readonly SeiCommunicationPublicKeyRef[];
  readonly replacement: {
    readonly encryption: Omit<SeiCommunicationPublicKeyRef, 'role' | 'revokedAt'>;
    readonly authentication: Omit<SeiCommunicationPublicKeyRef, 'role' | 'revokedAt'>;
  };
  readonly rotatedAt: UtcInstant;
}): {
  readonly keys: readonly SeiCommunicationPublicKeyRef[];
  readonly keyVersion: number;
  readonly financialAuthorityTransferred: false;
} {
  const nextVersion = Math.max(1, ...input.current.map((k) => k.keyVersion)) + 1;
  const retired = input.current.map((k) =>
    Object.freeze({
      ...k,
      revokedAt: k.revokedAt ?? input.rotatedAt,
    }),
  );
  const encryption: SeiCommunicationPublicKeyRef = Object.freeze({
    ...input.replacement.encryption,
    role: 'COMMUNICATION_ENCRYPTION',
    keyVersion: nextVersion,
    revokedAt: null,
  });
  const authentication: SeiCommunicationPublicKeyRef = Object.freeze({
    ...input.replacement.authentication,
    role: 'COMMUNICATION_AUTHENTICATION',
    keyVersion: nextVersion,
    revokedAt: null,
  });
  return Object.freeze({
    keys: Object.freeze([...retired, encryption, authentication]),
    keyVersion: nextVersion,
    financialAuthorityTransferred: false,
  });
}