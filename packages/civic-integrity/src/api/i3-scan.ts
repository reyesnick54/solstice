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

/** Wave 9 verifier responses: reject payloads that join identity with ballot/reward fields. */
const VERIFIER_I3_IDENTITY_KEY_RE =
  /^(person|user|customer|actor|identity|email|phone|ip|ipAddress|userAgent|accountId|sessionId|deviceId|passport|ssn|nationalId)$/i;
const VERIFIER_I3_BALLOT_REWARD_KEY_RE =
  /^(ballot|nullifier|voucher|voucherSerial|recordKey|preparedHex|signatureHex|epochPseudonym|recordPseudonym|verifierPseudonym)$/i;
const VERIFIER_I3_FORBIDDEN_VALUE_RE =
  /^(0\.0\.0\.0|[0-9]{1,3}(\.[0-9]{1,3}){3}|mozilla\/|chrome\/)/i;

export type I3ScanFinding = Readonly<{
  readonly path: string;
  readonly reason: string;
}>;

export function scanValueForI3(path: string, value: unknown, findings: I3ScanFinding[]): void {
  if (value === null || value === undefined) {
    return;
  }
  if (typeof value === 'string') {
    const isRedeemSessionBearer = path.endsWith('.result.sessionBearer') || path === 'result.sessionBearer';
    if (
      path.endsWith('userAgent') ||
      path.includes('.ip') ||
      (path.includes('sessionBearer') && !isRedeemSessionBearer)
    ) {
      findings.push({ path, reason: 'verifier-private cross-epoch or network identifier in payload' });
    }
    if (VERIFIER_I3_FORBIDDEN_VALUE_RE.test(value) && (path.includes('response') || path === '$')) {
      findings.push({ path, reason: 'network fingerprint pattern in response' });
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => scanValueForI3(`${path}[${index}]`, entry, findings));
    return;
  }
  if (typeof value === 'object') {
    scanRecordForI3(path, value as Record<string, unknown>, findings);
  }
}

export function scanRecordForI3(path: string, record: Readonly<Record<string, unknown>>, findings: I3ScanFinding[]): void {
  const keys = Object.keys(record);
  const hasIdentity = keys.some((k) => VERIFIER_I3_IDENTITY_KEY_RE.test(k));
  const hasBallot = keys.some((k) => VERIFIER_I3_BALLOT_REWARD_KEY_RE.test(k));
  if (hasIdentity && hasBallot) {
    findings.push({ path, reason: 'I3: identity field combined with ballot/reward field in same object' });
  }
  for (const [key, value] of Object.entries(record)) {
    const child = path === '$' ? key : `${path}.${key}`;
    if (VERIFIER_I3_BALLOT_REWARD_KEY_RE.test(key) && path.includes('otherVerifier')) {
      findings.push({ path: child, reason: 'another verifier ballot/reward field exposed' });
    }
    scanValueForI3(child, value, findings);
  }
}

export function assertI3Clean(value: unknown): void {
  const findings: I3ScanFinding[] = [];
  scanValueForI3('$', value, findings);
  if (findings.length > 0) {
    throw new Error(`I3 scan failed: ${JSON.stringify(findings)}`);
  }
}