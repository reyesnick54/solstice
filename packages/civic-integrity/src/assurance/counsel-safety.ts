/** Wording that must not appear in counsel pack prose (identifiers in backticks are checked separately). */
export const COUNSEL_PACK_FORBIDDEN_PHRASES = Object.freeze([
  'is compliant',
  'is legal',
  'complies with',
  'approved by counsel',
  'CONFIRMED_BY_COUNSEL',
] as const);

/**
 * Counsel-pack JSON scan denylist — field names must stay identical to
 * `src/testimony/prohibited-fields.ts` (assurance may not import testimony modules).
 */
export const COUNSEL_PACK_PROHIBITED_JSON_KEYS = Object.freeze([
  'name',
  'firstName',
  'lastName',
  'contact',
  'email',
  'phone',
  'phoneNumber',
  'address',
  'addressLine',
  'street',
  'streetAddress',
  'ip',
  'ipAddress',
  'deviceId',
  'deviceIdentifier',
  'freeText',
  'narrative',
  'victimName',
  'perpetratorName',
  'allegedPerpetrator',
  'personName',
  'latitude',
  'longitude',
  'gps',
  'gpsCoordinates',
  'walletAddress',
  'politicalOpinion',
  'partyAffiliation',
] as const);

const PROHIBITED_JSON_KEY_SET = new Set<string>(COUNSEL_PACK_PROHIBITED_JSON_KEYS);

export function scanCounselPackConclusionPhrases(text: string): readonly string[] {
  const lower = text.toLowerCase();
  const hits: string[] = [];
  for (const phrase of COUNSEL_PACK_FORBIDDEN_PHRASES) {
    const needle = phrase.toLowerCase();
    let idx = 0;
    while (idx < lower.length) {
      const found = lower.indexOf(needle, idx);
      if (found < 0) break;
      const before = found > 0 ? text[found - 1] : '';
      const after = found + needle.length < text.length ? text[found + needle.length] : '';
      const inCode = before === '`' || after === '`';
      if (!inCode) {
        hits.push(phrase);
        break;
      }
      idx = found + needle.length;
    }
  }
  return Object.freeze(hits);
}

export function assertCounselPackConclusionFree(text: string): void {
  const hits = scanCounselPackConclusionPhrases(text);
  if (hits.length > 0) {
    throw new Error(`counsel pack conclusion phrase scan failed: ${hits.join(', ')}`);
  }
}

export function assertCounselPackNoTestimonyProhibitedFields(value: unknown, path = ''): void {
  if (value === null || value === undefined) {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      assertCounselPackNoTestimonyProhibitedFields(value[i], `${path}[${i}]`);
    }
    return;
  }
  if (typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (PROHIBITED_JSON_KEY_SET.has(key)) {
        throw new TypeError(`counsel pack prohibits testimony field ${path ? `${path}.` : ''}${key}`);
      }
      assertCounselPackNoTestimonyProhibitedFields(child, path ? `${path}.${key}` : key);
    }
  }
}