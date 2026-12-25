const testimonyPlaintextBrand = Symbol.for('@solstice/civic-integrity/TestimonyPlaintext');

/** Partner-side decoded testimony bytes — must not be imported outside src/testimony/. */
export type TestimonyPlaintext = Readonly<{
  readonly [testimonyPlaintextBrand]: true;
  readonly canonicalBytes: Uint8Array;
}>;

export function brandTestimonyPlaintext(canonicalBytes: Uint8Array): TestimonyPlaintext {
  return Object.freeze({
    [testimonyPlaintextBrand]: true as const,
    canonicalBytes: canonicalBytes.slice(),
  });
}

export function isTestimonyPlaintext(value: unknown): value is TestimonyPlaintext {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as TestimonyPlaintext)[testimonyPlaintextBrand] === true
  );
}