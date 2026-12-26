import { TESTIMONY_PROHIBITED_FIELDS, assertNoTestimonyProhibitedFields } from '../testimony/prohibited-fields.ts';

/** Wording that must not appear in counsel pack prose (identifiers in backticks are checked separately). */
export const COUNSEL_PACK_FORBIDDEN_PHRASES = Object.freeze([
  'is compliant',
  'is legal',
  'complies with',
  'approved by counsel',
  'CONFIRMED_BY_COUNSEL',
] as const);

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

export function assertCounselPackNoTestimonyProhibitedFields(value: unknown): void {
  assertNoTestimonyProhibitedFields(value);
}

export { TESTIMONY_PROHIBITED_FIELDS };