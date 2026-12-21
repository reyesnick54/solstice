import { civicRecordDigest } from '../codec/hash.ts';
import { normalizeExtractedTextNfc } from './canonical-text.ts';
import {
  assertPositiveByteSpan,
  sliceCanonicalBytes,
  type CipByteSpan,
  type CipSpanAlignmentSegment,
} from './spans.ts';

export type CipTranslatorHuman = Readonly<{
  readonly kind: 'HUMAN';
  readonly curatorId: string;
}>;

/** Machine translations are produced only from an ai-runtime proposal (see machine-translation-proposal.ts). */
export type CipTranslatorMachine = Readonly<{
  readonly kind: 'MACHINE';
  readonly modelId: string;
  readonly modelVersion: string;
  readonly proposalId: string;
}>;

export type CipTranslator = CipTranslatorHuman | CipTranslatorMachine;

export type CipTranslationRecordV1 = Readonly<{
  readonly schemaVersion: 'cip.translation_record.v1';
  readonly translationId: string;
  readonly sourceSnapshotDigest: string;
  readonly sourceByteSpan: CipByteSpan;
  readonly targetLanguage: string;
  readonly translatedText: string;
  readonly translator: CipTranslator;
  readonly alignment: readonly CipSpanAlignmentSegment[];
  readonly recordedAtUtc: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
}>;

export function digestTranslationRecord(record: CipTranslationRecordV1): string {
  return civicRecordDigest('sunrey/civic/translation_record/v1', record);
}

export function validateTranslationRecord(record: CipTranslationRecordV1): void {
  assertPositiveByteSpan(record.sourceByteSpan, 'sourceByteSpan');
  if (record.targetLanguage.length === 0) {
    throw new TypeError('targetLanguage is required');
  }
  const normalized = normalizeExtractedTextNfc(record.translatedText);
  if (normalized !== record.translatedText) {
    throw new TypeError('translatedText must be Unicode NFC');
  }
  if (record.translator.kind === 'HUMAN') {
    if (record.translator.curatorId.length === 0) {
      throw new TypeError('curatorId is required for HUMAN translator');
    }
  } else {
    if (record.translator.modelId.length === 0 || record.translator.modelVersion.length === 0) {
      throw new TypeError('modelId and modelVersion are required for MACHINE translator');
    }
    if (record.translator.proposalId.length === 0) {
      throw new TypeError('proposalId is required for MACHINE translator');
    }
  }
  for (const [index, segment] of record.alignment.entries()) {
    if (segment.translatedTextLength <= 0n || segment.sourceByteLength <= 0n) {
      throw new RangeError(`alignment[${index}] lengths must be positive`);
    }
  }
}

export function translatedSegmentText(record: CipTranslationRecordV1, segment: CipSpanAlignmentSegment): string {
  const start = Number(segment.translatedTextStart);
  const end = start + Number(segment.translatedTextLength);
  if (end > record.translatedText.length) {
    throw new RangeError('alignment segment exceeds translated text');
  }
  return record.translatedText.slice(start, end);
}

export function sourceBytesForAlignmentSegment(
  snapshotBytes: Uint8Array,
  segment: CipSpanAlignmentSegment,
): Uint8Array {
  const span: CipByteSpan = {
    offset: segment.sourceByteOffset,
    length: segment.sourceByteLength,
  };
  return sliceCanonicalBytes(snapshotBytes, span);
}

export function roundTripAlignmentSegment(
  snapshotBytes: Uint8Array,
  record: CipTranslationRecordV1,
  segment: CipSpanAlignmentSegment,
): Readonly<{ readonly translatedSlice: string; readonly canonicalBytes: Uint8Array }> {
  return Object.freeze({
    translatedSlice: translatedSegmentText(record, segment),
    canonicalBytes: sourceBytesForAlignmentSegment(snapshotBytes, segment),
  });
}

export function isMachineTranslated(record: CipTranslationRecordV1): boolean {
  return record.translator.kind === 'MACHINE';
}