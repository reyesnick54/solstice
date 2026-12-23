/**
 * Runtime I3 scan for Wave 9 API tests: reject payloads that join identity with ballot/reward fields.
 */

const IDENTITY_KEY_RE =
  /^(person|user|customer|actor|identity|email|phone|ip|ipAddress|userAgent|accountId|sessionId|deviceId|passport|ssn|nationalId)$/i;
const BALLOT_REWARD_KEY_RE =
  /^(ballot|nullifier|voucher|voucherSerial|recordKey|preparedHex|signatureHex|epochPseudonym|recordPseudonym|verifierPseudonym)$/i;

const FORBIDDEN_VALUE_IN_RESPONSE_RE =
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
    if (path.endsWith('userAgent') || path.includes('.ip') || path.includes('sessionBearer')) {
      findings.push({ path, reason: 'verifier-private cross-epoch or network identifier in payload' });
    }
    if (FORBIDDEN_VALUE_IN_RESPONSE_RE.test(value) && (path.includes('response') || path === '$')) {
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
  const hasIdentity = keys.some((k) => IDENTITY_KEY_RE.test(k));
  const hasBallot = keys.some((k) => BALLOT_REWARD_KEY_RE.test(k));
  if (hasIdentity && hasBallot) {
    findings.push({ path, reason: 'I3: identity field combined with ballot/reward field in same object' });
  }
  for (const [key, value] of Object.entries(record)) {
    const child = path === '$' ? key : `${path}.${key}`;
    if (BALLOT_REWARD_KEY_RE.test(key) && path.includes('otherVerifier')) {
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