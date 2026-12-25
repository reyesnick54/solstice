import { secureRandomBytes } from '@solstice/security';

export type RandomBytesPort = Readonly<{
  readonly randomBytes: (byteLength: number) => Uint8Array;
}>;

export function productionRandomBytesPort(): RandomBytesPort {
  return Object.freeze({
    randomBytes: (byteLength: number) => Uint8Array.from(secureRandomBytes(byteLength)),
  });
}