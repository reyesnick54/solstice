/**
 * ReyBeam product contracts — Wave 0 scaffolding only.
 *
 * Domain-only library: types and pure functions. No transport, no ledger
 * access, and no Execution Authority issuance in this package.
 */

export * from './object/index.ts';

export const REYBEAM_CAPABILITY_ID = 'sunrey-reybeam' as const;

export const REYBEAM_WAVE = 0 as const;

export type ReyBeamWave = typeof REYBEAM_WAVE;

/** Compile-time product posture for Wave 0 (contracts and scaffolding). */
export type ReyBeamWave0Posture = {
  readonly wave: ReyBeamWave;
  readonly domainOnly: true;
  readonly transportEnabled: false;
  readonly financialMutationEnabled: false;
  readonly liveConnectivity: false;
};

export function reybeamWave0Posture(): ReyBeamWave0Posture {
  return {
    wave: REYBEAM_WAVE,
    domainOnly: true,
    transportEnabled: false,
    financialMutationEnabled: false,
    liveConnectivity: false,
  };
}

export type ReyBeamPackageIdentity = {
  readonly npmName: '@solstice/reybeam';
  readonly capabilityId: typeof REYBEAM_CAPABILITY_ID;
};

export function reybeamPackageIdentity(): ReyBeamPackageIdentity {
  return {
    npmName: '@solstice/reybeam',
    capabilityId: REYBEAM_CAPABILITY_ID,
  };
}