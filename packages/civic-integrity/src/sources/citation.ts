import type { CipByteSpan } from './spans.ts';

/** Evidence citations must anchor to canonical snapshot bytes, never translation records. */
export type CipCanonicalCitationRef = Readonly<{
  readonly kind: 'CANONICAL_BYTE_SPAN';
  readonly snapshotDigest: string;
  readonly byteSpan: CipByteSpan;
}>;

export type CipForbiddenTranslationCitationRef = Readonly<{
  readonly kind: 'TRANSLATION_RECORD';
  readonly translationId: string;
  readonly translationDigest: string;
}>;

export type CipCitationRef = CipCanonicalCitationRef | CipForbiddenTranslationCitationRef;

export function isCanonicalCitationRef(ref: CipCitationRef): ref is CipCanonicalCitationRef {
  return ref.kind === 'CANONICAL_BYTE_SPAN';
}

export function assertCitationAnchoredToCanonical(ref: CipCitationRef): asserts ref is CipCanonicalCitationRef {
  if (ref.kind === 'TRANSLATION_RECORD') {
    throw new TypeError(
      'translations cannot be cited as evidence; anchor citations to canonical snapshot byte spans',
    );
  }
}

export function validateEvidenceCitationRef(ref: CipCitationRef): CipCanonicalCitationRef {
  assertCitationAnchoredToCanonical(ref);
  if (ref.snapshotDigest.length !== 64) {
    throw new TypeError('snapshotDigest must be a 64-char lowercase hex sha256 digest');
  }
  if (ref.byteSpan.offset < 0n || ref.byteSpan.length <= 0n) {
    throw new RangeError('citation byteSpan must be non-negative offset and positive length');
  }
  return ref;
}