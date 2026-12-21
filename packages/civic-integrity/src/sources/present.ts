import {
  extractTextFromSnapshot,
  snapshotCanonicalDigest,
  type CipExtractedText,
  type CipSnapshotContentType,
} from './canonical-text.ts';
import type { CipTranslationRecordV1 } from './translation.ts';
import { sliceCanonicalBytes, spansEqual, type CipByteSpan } from './spans.ts';

export type PresentedSourceExcerpt = Readonly<{
  readonly snapshotDigest: string;
  readonly byteSpan: CipByteSpan;
  readonly contentType: CipSnapshotContentType;
  readonly canonicalExcerptBytes: Uint8Array;
  readonly authoritativeText: string;
  readonly presentation: Readonly<{
    readonly targetLanguage: string;
    readonly displayText: string;
    readonly machineTranslated: boolean;
    readonly modelId?: string;
    readonly modelVersion?: string;
    readonly curatorId?: string;
  }> | null;
}>;

export function presentCanonicalExcerpt(input: {
  readonly snapshotBytes: Uint8Array;
  readonly contentType: CipSnapshotContentType;
  readonly byteSpan: CipByteSpan;
  readonly presentationLanguage?: string;
  readonly translation?: CipTranslationRecordV1;
}): PresentedSourceExcerpt {
  const snapshotDigest = snapshotCanonicalDigest(input.snapshotBytes);
  const extracted: CipExtractedText = extractTextFromSnapshot({
    contentType: input.contentType,
    snapshotBytes: input.snapshotBytes,
    byteSpan: input.byteSpan,
  });
  const canonicalExcerptBytes = sliceCanonicalBytes(input.snapshotBytes, input.byteSpan);

  let presentation: PresentedSourceExcerpt['presentation'] = null;
  if (input.translation) {
    if (input.translation.sourceSnapshotDigest !== snapshotDigest) {
      throw new TypeError('translation sourceSnapshotDigest does not match canonical snapshot');
    }
    if (!spansEqual(input.byteSpan, input.translation.sourceByteSpan)) {
      throw new TypeError('translation sourceByteSpan does not match presentation byteSpan');
    }
    const translator = input.translation.translator;
    presentation = Object.freeze(
      translator.kind === 'MACHINE'
        ? {
            targetLanguage: input.translation.targetLanguage,
            displayText: input.translation.translatedText,
            machineTranslated: true,
            modelId: translator.modelId,
            modelVersion: translator.modelVersion,
          }
        : {
            targetLanguage: input.translation.targetLanguage,
            displayText: input.translation.translatedText,
            machineTranslated: false,
            curatorId: translator.curatorId,
          },
    );
  } else if (input.presentationLanguage !== undefined) {
    presentation = Object.freeze({
      targetLanguage: input.presentationLanguage,
      displayText: extracted.normalizedText,
      machineTranslated: false,
    });
  }

  return Object.freeze({
    snapshotDigest,
    byteSpan: input.byteSpan,
    contentType: input.contentType,
    canonicalExcerptBytes,
    authoritativeText: extracted.normalizedText,
    presentation,
  });
}