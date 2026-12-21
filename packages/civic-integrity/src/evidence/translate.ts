import type { UtcInstant } from '@solstice/domain';

import type { CivicTranslationLink } from './digest.ts';

export function civicTranslationLinkId(sourceDigest: string, targetDigest: string, languageTo: string): string {
  return `civic.xlate.${sourceDigest.slice(0, 16)}.${languageTo}.${targetDigest.slice(0, 16)}`;
}

export function registerTranslationLink(input: {
  readonly sourceSnapshotDigest: string;
  readonly targetSnapshotDigest: string;
  readonly languageFrom: string;
  readonly languageTo: string;
  readonly knowableAt: UtcInstant;
  readonly recordedAt: UtcInstant;
}): CivicTranslationLink {
  return Object.freeze({
    linkId: civicTranslationLinkId(input.sourceSnapshotDigest, input.targetSnapshotDigest, input.languageTo),
    sourceSnapshotDigest: input.sourceSnapshotDigest,
    targetSnapshotDigest: input.targetSnapshotDigest,
    languageFrom: input.languageFrom,
    languageTo: input.languageTo,
    knowableAt: input.knowableAt,
    recordedAt: input.recordedAt,
  });
}