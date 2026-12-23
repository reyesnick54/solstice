import { CIVIC_DENYLISTED_FIELD_KEYS } from '../events/common.ts';
import { CivicPlatformApiError } from './access.ts';

const VERIFIER_PSEUDONYM_KEY_RE = /^(epochPseudonym|nullifier|verifierPseudonym)$/i;

/** Deep-scan JSON destined for public civic responses (I3). */
export function scanPublicCivicJson(value: unknown, path = 'payload', options: { readonly allowVerifierRefs?: boolean } = {}): void {
  if (value === null || typeof value !== 'object') {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      scanPublicCivicJson(value[i], `${path}[${i}]`, options);
    }
    return;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if ((CIVIC_DENYLISTED_FIELD_KEYS as readonly string[]).includes(key)) {
      throw new CivicPlatformApiError({
        code: 'VALIDATION_FAILED',
        message: `denylisted field ${key} at ${path}`,
        httpStatus: 500,
      });
    }
    if (!options.allowVerifierRefs && VERIFIER_PSEUDONYM_KEY_RE.test(key) && path.startsWith('payload.data') && !path.includes('verifier')) {
      // Public read models must not expose verifier linkage outside verifier namespace handlers.
      if (typeof child === 'string' && child.length > 0 && !path.includes('/verifier')) {
        throw new CivicPlatformApiError({
          code: 'VALIDATION_FAILED',
          message: `verifier reference field ${key} at ${path}`,
          httpStatus: 500,
        });
      }
    }
    scanPublicCivicJson(child, `${path}.${key}`, options);
  }
}