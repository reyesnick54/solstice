import { secureRandomBytes } from '@solstice/security';

const deterministicRandomBrand = Symbol.for('@solstice/civic-integrity/DeterministicRandomBytes');

export type RandomBytesPort = Readonly<{
  readonly randomBytes: (length: number) => Uint8Array;
}>;

export const productionRandomBytesPort: RandomBytesPort = Object.freeze({
  randomBytes(length: number): Uint8Array {
    return secureRandomBytes(length);
  },
});

/** Test-only RNG — construct only via createDeterministicRandomBytesForTest in fixtures. */
export type DeterministicRandomBytes = RandomBytesPort &
  Readonly<{
    readonly [deterministicRandomBrand]: true;
  }>;

export function brandDeterministicRandomBytes(port: RandomBytesPort): DeterministicRandomBytes {
  return Object.freeze({
    ...port,
    [deterministicRandomBrand]: true as const,
  });
}

export function isDeterministicRandomBytes(value: RandomBytesPort): value is DeterministicRandomBytes {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as DeterministicRandomBytes)[deterministicRandomBrand] === true
  );
}