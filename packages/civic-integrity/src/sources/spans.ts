/** Byte spans always refer to canonical snapshot bytes (never translated text). */

export type CipByteSpan = Readonly<{
  readonly offset: bigint;
  readonly length: bigint;
}>;

export type CipSpanAlignmentSegment = Readonly<{
  /** UTF-16 code unit offset in normalized translated text (presentation only). */
  readonly translatedTextStart: bigint;
  readonly translatedTextLength: bigint;
  readonly sourceByteOffset: bigint;
  readonly sourceByteLength: bigint;
}>;

export function assertPositiveByteSpan(span: CipByteSpan, label = 'byte span'): void {
  if (span.offset < 0n || span.length <= 0n) {
    throw new RangeError(`${label} offset must be non-negative and length must be positive`);
  }
}

export function sliceCanonicalBytes(snapshotBytes: Uint8Array, span: CipByteSpan): Uint8Array {
  assertPositiveByteSpan(span);
  const start = Number(span.offset);
  const end = start + Number(span.length);
  if (end > snapshotBytes.length) {
    throw new RangeError('byte span exceeds canonical snapshot length');
  }
  return snapshotBytes.subarray(start, end);
}

export function spansEqual(a: CipByteSpan, b: CipByteSpan): boolean {
  return a.offset === b.offset && a.length === b.length;
}