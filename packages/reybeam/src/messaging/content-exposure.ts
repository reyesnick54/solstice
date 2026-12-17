export type ReyBeamContentExposureSite = 'relay' | 'global_plane';

export type ReyBeamObservedContentKind = 'plaintext' | 'cose_encrypt0' | 'digest_only';

export const REYBEAM_PLAINTEXT_EXPOSURE = 'PLAINTEXT_CONTENT_EXPOSED' as const;

export type ReyBeamContentExposureViolation = Readonly<{
  readonly code: typeof REYBEAM_PLAINTEXT_EXPOSURE;
  readonly site: ReyBeamContentExposureSite;
  readonly detail: string;
}>;

export function validateContentExposureAtSite(
  site: ReyBeamContentExposureSite,
  observed: ReyBeamObservedContentKind,
): ReyBeamContentExposureViolation | null {
  if (observed === 'plaintext') {
    return Object.freeze({
      code: REYBEAM_PLAINTEXT_EXPOSURE,
      site,
      detail:
        site === 'relay'
          ? 'relay observed decryptable message plaintext'
          : 'global control plane observed raw message content',
    });
  }
  if (site === 'global_plane' && observed === 'cose_encrypt0') {
    return Object.freeze({
      code: REYBEAM_PLAINTEXT_EXPOSURE,
      site,
      detail: 'global control plane must not retain ciphertext payload bytes',
    });
  }
  return null;
}