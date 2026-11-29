import type { DeviceCredentialRef } from './types.ts';
import { ed25519FromSeed, seedFromDeviceLabel } from './signing.ts';

export function rotateDeviceCredential(
  current: DeviceCredentialRef,
  replacementSeedLabel: string,
  expiresAt: string,
): DeviceCredentialRef {
  const seed = seedFromDeviceLabel(replacementSeedLabel);
  const keys = ed25519FromSeed(seed);
  return Object.freeze({
    credentialId: `${current.credentialId}-rotated`,
    publicKeyHex: keys.publicKeyHex,
    suiteId: 'SUNREY_ED25519_V1',
    hardwareBacked: current.hardwareBacked,
    attestationRef: current.attestationRef,
    expiresAt,
    revoked: false,
  });
}

export function revokeDeviceCredential(current: DeviceCredentialRef): DeviceCredentialRef {
  return Object.freeze({ ...current, revoked: true });
}

export function reassignOperatorOnProfile<T extends { readonly assetOperatorRef: string; readonly controllingPrincipalRef: string }>(
  profile: T,
  newOperatorRef: string,
  newPrincipalRef: string,
): T {
  return Object.freeze({
    ...profile,
    assetOperatorRef: newOperatorRef,
    controllingPrincipalRef: newPrincipalRef,
  });
}