/**
 * SkyRey Wave 7 hybrid post-quantum settlement signer profile (packages/security).
 */

import {
  SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1,
  createDefaultCryptoSuiteRegistry,
} from '@solstice/security';

import { SKYREY_PRIVACY_PARAMS_TESTNET_V1 } from './params.ts';

export const SKYREY_PRIVACY_HYBRID_SUITE_ID = SKYREY_PRIVACY_PARAMS_TESTNET_V1.hybridSettlementSuiteId;

export const SKYREY_PRIVACY_HYBRID_PROFILE_DOMAIN = 'sunrey/civic/settlement_signing/v1' as const;

export function skyreyPrivacyHybridSuiteRegistered(): boolean {
  return createDefaultCryptoSuiteRegistry().get(SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1).ok;
}