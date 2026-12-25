/** Partner-held testimony bytes — must not be imported outside src/testimony (aggregation consumes after open). */

const TESTIMONY_PLAINTEXT_BRAND = Symbol.for('solstice.cip.testimony.plaintext.v1');

export type TestimonyPlaintext = Readonly<{
  readonly brand: typeof TESTIMONY_PLAINTEXT_BRAND;
  readonly bytes: Uint8Array;
}>;

export function testimonyPlaintext(bytes: Uint8Array): TestimonyPlaintext {
  if (bytes.length === 0) {
    throw new RangeError('testimony plaintext must be non-empty');
  }
  return Object.freeze({
    brand: TESTIMONY_PLAINTEXT_BRAND,
    bytes: new Uint8Array(bytes),
  });
}

export function isTestimonyPlaintext(value: unknown): value is TestimonyPlaintext {
  return (
    typeof value === 'object' &&
    value !== null &&
    'brand' in value &&
    (value as TestimonyPlaintext).brand === TESTIMONY_PLAINTEXT_BRAND &&
    (value as TestimonyPlaintext).bytes instanceof Uint8Array
  );
}