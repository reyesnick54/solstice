/**
 * Algorithm A3 (part 1) — byte-exact span entailment (P5.2).
 *
 * A proposal survives only if every citation points at bytes of an anchored,
 * non-quarantined original snapshot, the quoted text equals those bytes
 * exactly, spans never split a UTF-8 code point, and every figure (number,
 * date, instrument code) in the assertion appears in at least one cited span
 * after the versioned numeral/date normalizer below.
 *
 * Pure functions: no I/O, no floating point, no locale-aware comparison.
 */

import type { CipCitationRef } from '../sources/citation.ts';

export const CIP_SPAN_ENTAILMENT_REASON_CODES = [
  'NO_CITATION',
  'SPAN_OUT_OF_RANGE',
  'SPAN_NOT_EXACT',
  'SPLIT_CODEPOINT',
  'SNAPSHOT_NOT_ANCHORED',
  'SNAPSHOT_QUARANTINED',
  'VALUE_NOT_IN_SPAN',
  'TRANSLATION_CITED',
] as const;
export type CipSpanEntailmentReasonCode = (typeof CIP_SPAN_ENTAILMENT_REASON_CODES)[number];

export const CIP_FIGURE_NORMALIZER_VERSION = 'cip.normalizer.figures.v1' as const;

/** Read-only view of anchored original snapshots (implemented over the evidence layer). */
export type CipSpanEvidencePort = {
  /** Original snapshot bytes by content digest, or undefined when unknown. */
  snapshotBytes(snapshotDigest: string): Uint8Array | undefined;
  /** True when the snapshot was quarantined for personal data. */
  isQuarantined(snapshotDigest: string): boolean;
  /** True only when an inclusion proof verifies against an anchored batch root. */
  isAnchored(snapshotDigest: string): boolean;
};

export type CipEntailmentCitation = CipCitationRef & { readonly quoteUtf8?: string };

export type CipSpanEntailmentInput = Readonly<{
  /** Canonical text of the structured assertion (figures are taken from here). */
  readonly assertionUtf8: string;
  readonly citations: readonly CipEntailmentCitation[];
}>;

export type CipSpanEntailmentResult =
  | { readonly ok: true; readonly figures: readonly string[]; readonly normalizerVersion: string }
  | {
      readonly ok: false;
      readonly reason: CipSpanEntailmentReasonCode;
      readonly citationIndex?: number;
      readonly figure?: string;
    };

const ENCODER = new TextEncoder();
const DECODER = new TextDecoder('utf-8', { fatal: true });

function reject(
  reason: CipSpanEntailmentReasonCode,
  extra: { citationIndex?: number; figure?: string } = {},
): CipSpanEntailmentResult {
  return Object.freeze({ ok: false as const, reason, ...extra });
}

function isContinuationByte(byte: number): boolean {
  return (byte & 0xc0) === 0x80;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}

/** Check one proposal's citations and figures against anchored originals. */
export function checkSpanEntailment(
  input: CipSpanEntailmentInput,
  evidence: CipSpanEvidencePort,
): CipSpanEntailmentResult {
  if (input.citations.length === 0) {
    return reject('NO_CITATION');
  }
  const spanTexts: string[] = [];
  for (let index = 0; index < input.citations.length; index += 1) {
    const citation = input.citations[index]!;
    if (citation.kind !== 'CANONICAL_BYTE_SPAN') {
      return reject('TRANSLATION_CITED', { citationIndex: index });
    }
    if (evidence.isQuarantined(citation.snapshotDigest)) {
      return reject('SNAPSHOT_QUARANTINED', { citationIndex: index });
    }
    const bytes = evidence.snapshotBytes(citation.snapshotDigest);
    if (!bytes || !evidence.isAnchored(citation.snapshotDigest)) {
      return reject('SNAPSHOT_NOT_ANCHORED', { citationIndex: index });
    }
    const { offset, length } = citation.byteSpan;
    const total = BigInt(bytes.length);
    if (offset < 0n || length <= 0n || offset + length > total) {
      return reject('SPAN_OUT_OF_RANGE', { citationIndex: index });
    }
    const start = Number(offset);
    const end = start + Number(length);
    if (isContinuationByte(bytes[start]!) || (end < bytes.length && isContinuationByte(bytes[end]!))) {
      return reject('SPLIT_CODEPOINT', { citationIndex: index });
    }
    const span = bytes.subarray(start, end);
    if (citation.quoteUtf8 === undefined || !bytesEqual(span, ENCODER.encode(citation.quoteUtf8))) {
      return reject('SPAN_NOT_EXACT', { citationIndex: index });
    }
    try {
      spanTexts.push(DECODER.decode(span));
    } catch {
      return reject('SPLIT_CODEPOINT', { citationIndex: index });
    }
  }
  const spanFigures = new Set<string>();
  for (const text of spanTexts) {
    for (const figure of extractNormalizedFigures(text)) {
      spanFigures.add(figure);
    }
  }
  const figures = extractNormalizedFigures(input.assertionUtf8);
  for (const figure of figures) {
    if (!spanFigures.has(figure)) {
      return reject('VALUE_NOT_IN_SPAN', { figure });
    }
  }
  return Object.freeze({
    ok: true as const,
    figures: Object.freeze([...figures]),
    normalizerVersion: CIP_FIGURE_NORMALIZER_VERSION,
  });
}

// ───────────── Versioned figure normalizer (cip.normalizer.figures.v1) ─────────────

/** Map Arabic-Indic (U+0660–0669) and Eastern Arabic (U+06F0–06F9) digits to ASCII. */
export function normalizeDigits(text: string): string {
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp >= 0x0660 && cp <= 0x0669) {
      out += String.fromCharCode(0x30 + cp - 0x0660);
    } else if (cp >= 0x06f0 && cp <= 0x06f9) {
      out += String.fromCharCode(0x30 + cp - 0x06f0);
    } else if (cp === 0x066b) {
      out += '.'; // Arabic decimal separator
    } else if (cp === 0x066c) {
      out += ','; // Arabic thousands separator
    } else {
      out += ch;
    }
  }
  return out;
}

const MONTHS: ReadonlyArray<readonly [string, number]> = Object.freeze([
  ['january', 1], ['february', 2], ['march', 3], ['april', 4], ['may', 5], ['june', 6],
  ['july', 7], ['august', 8], ['september', 9], ['october', 10], ['november', 11], ['december', 12],
  // Greek, nominative and genitive.
  ['ιανουάριος', 1], ['ιανουαρίου', 1], ['φεβρουάριος', 2], ['φεβρουαρίου', 2],
  ['μάρτιος', 3], ['μαρτίου', 3], ['απρίλιος', 4], ['απριλίου', 4], ['μάιος', 5], ['μαΐου', 5],
  ['ιούνιος', 6], ['ιουνίου', 6], ['ιούλιος', 7], ['ιουλίου', 7], ['αύγουστος', 8], ['αυγούστου', 8],
  ['σεπτέμβριος', 9], ['σεπτεμβρίου', 9], ['οκτώβριος', 10], ['οκτωβρίου', 10],
  ['νοέμβριος', 11], ['νοεμβρίου', 11], ['δεκέμβριος', 12], ['δεκεμβρίου', 12],
]);

function monthNumber(word: string): number | undefined {
  const lower = word.toLowerCase();
  for (const [name, value] of MONTHS) {
    if (name === lower) {
      return value;
    }
  }
  return undefined;
}

function pad2(value: number): string {
  return value < 10 ? `0${value}` : `${value}`;
}

function isoDate(year: string, month: number, day: number): string | undefined {
  if (month < 1 || month > 12 || day < 1 || day > 31 || year.length !== 4) {
    return undefined;
  }
  return `D:${year}-${pad2(month)}-${pad2(day)}`;
}

const LETTER = '\\p{L}';
const ISO_DATE = /(?<![0-9])(\d{4})-(\d{2})-(\d{2})(?![0-9])/gu;
const DAY_MONTH_YEAR = new RegExp(`(?<![0-9])(\\d{1,2})\\s+(${LETTER}+)\\s+(\\d{4})(?![0-9])`, 'gu');
const MONTH_DAY_YEAR = new RegExp(`(${LETTER}+)\\s+(\\d{1,2}),?\\s+(\\d{4})(?![0-9])`, 'gu');
const INSTRUMENT = /(?<![\p{L}\p{N}])[A-Z]{2,}(?:-[A-Z0-9]+)+(?![\p{L}\p{N}])/gu;
const NUMBER = /\d+(?:,\d{3})*(?:\.\d+)?/gu;

function blank(text: string, start: number, length: number): string {
  return text.slice(0, start) + ' '.repeat(length) + text.slice(start + length);
}

/**
 * Extract canonical figures: `D:YYYY-MM-DD` dates (ISO, English and Greek
 * month names), `I:CODE` instrument codes, and `N:digits[.digits]` numbers with
 * thousands separators removed and leading zeros dropped. Dates are taken
 * first so their digits do not also count as standalone numbers.
 */
export function extractNormalizedFigures(text: string): readonly string[] {
  let work = normalizeDigits(text.normalize('NFC'));
  const figures = new Set<string>();
  for (const pattern of [ISO_DATE, DAY_MONTH_YEAR, MONTH_DAY_YEAR]) {
    for (const match of [...work.matchAll(pattern)]) {
      let figure: string | undefined;
      if (pattern === ISO_DATE) {
        figure = isoDate(match[1]!, Number(match[2]), Number(match[3]));
      } else if (pattern === DAY_MONTH_YEAR) {
        const month = monthNumber(match[2]!);
        figure = month === undefined ? undefined : isoDate(match[3]!, month, Number(match[1]));
      } else {
        const month = monthNumber(match[1]!);
        figure = month === undefined ? undefined : isoDate(match[3]!, month, Number(match[2]));
      }
      if (figure) {
        figures.add(figure);
        work = blank(work, match.index!, match[0].length);
      }
    }
  }
  for (const match of work.matchAll(INSTRUMENT)) {
    figures.add(`I:${match[0]}`);
  }
  for (const match of work.matchAll(NUMBER)) {
    const raw = match[0].replace(/,/gu, '');
    const [intPart, fracPart] = raw.split('.');
    const intCanonical = intPart!.replace(/^0+(?=\d)/u, '');
    figures.add(fracPart === undefined ? `N:${intCanonical}` : `N:${intCanonical}.${fracPart}`);
  }
  return Object.freeze([...figures].sort(compareCodeUnits));
}

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Parse a normalized `N:` figure into integer minor units (scale 0).
 * Uses the first matching figure when several numbers are cited.
 */
export function minorUnitsFromNormalizedFigures(figures: readonly string[]): bigint | undefined {
  for (const figure of figures) {
    if (!figure.startsWith('N:')) {
      continue;
    }
    const raw = figure.slice(2);
    const [intPart, fracPart] = raw.split('.');
    if (fracPart !== undefined && fracPart.replace(/0+$/u, '').length > 0) {
      return undefined;
    }
    try {
      return BigInt(intPart!);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function observationQuantityEntailedBySpans(input: {
  readonly assertionUtf8: string;
  readonly valueMinor: bigint;
  readonly citations: CipSpanEntailmentInput['citations'];
}, evidence: CipSpanEvidencePort): CipSpanEntailmentResult {
  const entailment = checkSpanEntailment(
    { assertionUtf8: input.assertionUtf8, citations: input.citations },
    evidence,
  );
  if (!entailment.ok) {
    return entailment;
  }
  const minor = minorUnitsFromNormalizedFigures(entailment.figures);
  if (minor === undefined) {
    return reject('VALUE_NOT_IN_SPAN', { figure: input.valueMinor.toString(10) });
  }
  if (minor !== input.valueMinor) {
    return reject('VALUE_NOT_IN_SPAN', { figure: input.valueMinor.toString(10) });
  }
  return entailment;
}
