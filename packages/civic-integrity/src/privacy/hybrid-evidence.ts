/** Seal privacy-plane hybrid co-signatures into the canonical Evidence Vault. */

import type { Clock } from '@solstice/config';
import type { EvidenceVault } from '@solstice/evidence';

import type { PrivacyHybridCoSignatureV1 } from './hybrid-co-sign.ts';

export const PRIVACY_HYBRID_CO_SIGNATURE_KIND = 'cip.privacy.hybrid_co_signature.v1' as const;

export function sealPrivacyHybridCoSignature(
  vault: EvidenceVault,
  coSignature: PrivacyHybridCoSignatureV1,
  _clock: Clock,
): void {
  vault.seal(PRIVACY_HYBRID_CO_SIGNATURE_KIND, coSignature);
}