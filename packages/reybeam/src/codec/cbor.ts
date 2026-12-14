/**
 * RFC 8949 canonical CBOR encode/decode for ReyBeam deterministic objects.
 *
 * Canonical form: definite lengths only, shortest integer encodings, map keys
 * sorted by encoded key length then lexicographic byte order, no float when an
 * integer encoding exists.
 */

export type CborMap = ReadonlyMap<string, CborValue>;

export type CborValue =
  | null
  | boolean
  | number
  | bigint
  | string
  | Uint8Array
  | readonly CborValue[]
  | CborMap;

export class CborDecodeError extends Error {
  override readonly name = 'CborDecodeError';
}

const TAG_REYBEAM_BIGINT = 220 as const;

function err(message: string): never {
  throw new CborDecodeError(message);
}

/** CBOR unsigned-integer bytes only; avoids `Number(bigint)` (ReyBeam lint). */
function bigintToUInt(n: bigint, maxInclusive: bigint): number {
  if (n < 0n || n > maxInclusive) {
    err('bigint out of range for CBOR encoding');
  }
  return parseInt(n.toString(10), 10);
}

function isMap(value: CborValue): value is CborMap {
  return value instanceof Map;
}

function pushBytes(chunks: Uint8Array[], chunk: Uint8Array): void {
  chunks.push(chunk);
}

function concat(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function encodeUnsigned(major: number, value: bigint | number): Uint8Array {
  const n = typeof value === 'bigint' ? value : BigInt(value);
  if (n < 0n) {
    err('encodeUnsigned: negative value');
  }
  const majorByte = major << 5;
  if (n < 24n) {
    return Uint8Array.of(majorByte | bigintToUInt(n, 23n));
  }
  if (n < 256n) {
    return Uint8Array.of(majorByte | 24, bigintToUInt(n, 255n));
  }
  if (n < 65_536n) {
    const buf = new Uint8Array(3);
    buf[0] = majorByte | 25;
    buf[1] = bigintToUInt((n >> 8n) & 0xffn, 255n);
    buf[2] = bigintToUInt(n & 0xffn, 255n);
    return buf;
  }
  if (n < 4_294_967_296n) {
    const buf = new Uint8Array(5);
    buf[0] = majorByte | 26;
    const view = new DataView(buf.buffer);
    view.setUint32(1, bigintToUInt(n, 4_294_967_295n), false);
    return buf;
  }
  const buf = new Uint8Array(9);
  buf[0] = majorByte | 27;
  const view = new DataView(buf.buffer);
  view.setBigUint64(1, n, false);
  return buf;
}

function encodeNegative(value: bigint | number): Uint8Array {
  let n = typeof value === 'bigint' ? value : BigInt(value);
  if (n >= 0n) {
    err('encodeNegative: non-negative value');
  }
  n = -1n - n;
  return encodeUnsigned(1, n);
}

function encodeInteger(value: bigint | number): Uint8Array {
  const n = typeof value === 'bigint' ? value : BigInt(value);
  if (n >= 0n) {
    return encodeUnsigned(0, n);
  }
  return encodeNegative(n);
}

function encodeFloat64(value: number): Uint8Array {
  const buf = new Uint8Array(9);
  buf[0] = 0xf9;
  const view = new DataView(buf.buffer);
  const f32 = Math.fround(value);
  if (f32 === value && Number.isFinite(value)) {
    buf[0] = 0xfa;
    view.setFloat32(1, f32, false);
    return buf.subarray(0, 5);
  }
  buf[0] = 0xfb;
  view.setFloat64(1, value, false);
  return buf;
}

function encodeNumber(value: number): Uint8Array {
  if (!Number.isFinite(value)) {
    err('non-finite number is not supported');
  }
  if (Number.isInteger(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER) {
    return encodeInteger(BigInt(value));
  }
  if (Number.isInteger(value)) {
    err('integer outside safe integer range must use bigint');
  }
  return encodeFloat64(value);
}

function encodeStringHeader(major: number, length: number): Uint8Array {
  return encodeUnsigned(major, length);
}

function encodeUtf8(text: string): Uint8Array {
  const bytes = new TextEncoder().encode(text);
  const chunks: Uint8Array[] = [];
  pushBytes(chunks, encodeStringHeader(3, bytes.length));
  pushBytes(chunks, bytes);
  return concat(chunks);
}

function encodeByteString(bytes: Uint8Array): Uint8Array {
  const chunks: Uint8Array[] = [];
  pushBytes(chunks, encodeStringHeader(2, bytes.length));
  pushBytes(chunks, bytes);
  return concat(chunks);
}

function encodeBoolean(value: boolean): Uint8Array {
  return Uint8Array.of(value ? 0xf5 : 0xf4);
}

function encodeNull(): Uint8Array {
  return Uint8Array.of(0xf6);
}

function encodeTag(tag: number, body: Uint8Array): Uint8Array {
  const chunks: Uint8Array[] = [];
  pushBytes(chunks, encodeUnsigned(6, tag));
  pushBytes(chunks, body);
  return concat(chunks);
}

function sortMapEntries(entries: readonly [string, CborValue][]): [string, CborValue][] {
  const keyed = entries.map(([k, v]) => {
    const encKey = encodeUtf8(k);
    return { k, v, encKey };
  });
  keyed.sort((a, b) => {
    if (a.encKey.length !== b.encKey.length) {
      return a.encKey.length - b.encKey.length;
    }
    for (let i = 0; i < a.encKey.length; i += 1) {
      const diff = (a.encKey[i] ?? 0) - (b.encKey[i] ?? 0);
      if (diff !== 0) {
        return diff;
      }
    }
    return 0;
  });
  return keyed.map((e) => [e.k, e.v]);
}

export function encodeCanonicalCbor(value: CborValue): Uint8Array {
  if (value === null) {
    return encodeNull();
  }
  if (typeof value === 'boolean') {
    return encodeBoolean(value);
  }
  if (typeof value === 'string') {
    return encodeUtf8(value);
  }
  if (typeof value === 'bigint') {
    return encodeTag(TAG_REYBEAM_BIGINT, encodeInteger(value));
  }
  if (typeof value === 'number') {
    return encodeNumber(value);
  }
  if (value instanceof Uint8Array) {
    return encodeByteString(value);
  }
  if (Array.isArray(value)) {
    const chunks: Uint8Array[] = [];
    pushBytes(chunks, encodeUnsigned(4, value.length));
    for (const item of value) {
      pushBytes(chunks, encodeCanonicalCbor(item));
    }
    return concat(chunks);
  }
  if (isMap(value)) {
    const entries = sortMapEntries([...value.entries()]);
    const chunks: Uint8Array[] = [];
    pushBytes(chunks, encodeUnsigned(5, entries.length));
    for (const [k, v] of entries) {
      pushBytes(chunks, encodeUtf8(k));
      pushBytes(chunks, encodeCanonicalCbor(v));
    }
    return concat(chunks);
  }
  err('unsupported CBOR value type');
}

type Decoder = {
  readonly bytes: Uint8Array;
  offset: number;
};

function readByte(dec: Decoder): number {
  if (dec.offset >= dec.bytes.length) {
    err('unexpected end of CBOR input');
  }
  const b = dec.bytes[dec.offset] ?? err('unexpected end of CBOR input');
  dec.offset += 1;
  return b;
}

function readLength(dec: Decoder, additional: number): number {
  if (additional < 24) {
    return additional;
  }
  if (additional === 24) {
    return readByte(dec);
  }
  if (additional === 25) {
    const b0 = readByte(dec);
    const b1 = readByte(dec);
    return (b0 << 8) | b1;
  }
  if (additional === 26) {
    const start = dec.offset;
    dec.offset += 4;
    return new DataView(dec.bytes.buffer, dec.bytes.byteOffset + start, 4).getUint32(0, false);
  }
  if (additional === 27) {
    const start = dec.offset;
    dec.offset += 8;
    const n = new DataView(dec.bytes.buffer, dec.bytes.byteOffset + start, 8).getBigUint64(0, false);
    if (n > BigInt(Number.MAX_SAFE_INTEGER)) {
      err('overlong array or map');
    }
    return bigintToUInt(n, 2n ** 53n - 1n);
  }
  if (additional === 31) {
    err('indefinite-length encoding is not canonical');
  }
  err('reserved CBOR additional information');
}

function assertMinimalUnsigned(major: number, additional: number, value: number): void {
  if (additional < 24) {
    return;
  }
  if (additional === 24 && value >= 24) {
    return;
  }
  if (additional === 25 && value >= 256) {
    return;
  }
  if (additional === 26 && value >= 65_536) {
    return;
  }
  if (additional === 27 && value >= 4_294_967_296) {
    return;
  }
  err(`non-minimal integer encoding for major type ${major}`);
}

function readUnsigned(dec: Decoder, initial: number): number {
  const major = initial >> 5;
  const additional = initial & 0x1f;
  if (additional <= 27) {
    const value = readLength(dec, additional);
    assertMinimalUnsigned(major, additional, value);
    return value;
  }
  err('invalid unsigned integer head');
}

function readNegative(dec: Decoder, initial: number): number {
  const additional = initial & 0x1f;
  const magnitude = readLength(dec, additional);
  assertMinimalUnsigned(1, additional, magnitude);
  return -1 - magnitude;
}

function readBytes(dec: Decoder, length: number): Uint8Array {
  const start = dec.offset;
  dec.offset += length;
  if (dec.offset > dec.bytes.length) {
    err('unexpected end of CBOR byte string');
  }
  return dec.bytes.subarray(start, start + length);
}

function readUtf8(dec: Decoder, length: number): string {
  const bytes = readBytes(dec, length);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

function readFloat(dec: Decoder, additional: number): number {
  if (additional === 25) {
    err('half-precision float is not used in ReyBeam canonical CBOR');
  }
  if (additional === 26) {
    const start = dec.offset;
    dec.offset += 4;
    const value = new DataView(dec.bytes.buffer, dec.bytes.byteOffset + start, 4).getFloat32(0, false);
    if (Number.isInteger(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER) {
      err('float used where integer encoding is required');
    }
    return value;
  }
  if (additional === 27) {
    const start = dec.offset;
    dec.offset += 8;
    const value = new DataView(dec.bytes.buffer, dec.bytes.byteOffset + start, 8).getFloat64(0, false);
    if (Number.isInteger(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER) {
      err('float used where integer encoding is required');
    }
    return value;
  }
  err('unsupported floating-point encoding');
}

function decodeValue(dec: Decoder): CborValue {
  const initial = readByte(dec);
  const major = initial >> 5;
  const additional = initial & 0x1f;

  switch (major) {
    case 0:
      return readUnsigned(dec, initial);
    case 1:
      return readNegative(dec, initial);
    case 2: {
      const len = readLength(dec, additional);
      return readBytes(dec, len);
    }
    case 3: {
      const len = readLength(dec, additional);
      return readUtf8(dec, len);
    }
    case 4: {
      const len = readLength(dec, additional);
      const out: CborValue[] = [];
      for (let i = 0; i < len; i += 1) {
        out.push(decodeValue(dec));
      }
      return out;
    }
    case 5: {
      const len = readLength(dec, additional);
      const map = new Map<string, CborValue>();
      let prevKeyEnc: Uint8Array | null = null;
      for (let i = 0; i < len; i += 1) {
        const keyStart = dec.offset;
        const keyValue = decodeValue(dec);
        if (typeof keyValue !== 'string') {
          err('map key must be a UTF-8 string');
        }
        const keyEnd = dec.offset;
        const encKey = dec.bytes.subarray(keyStart, keyEnd);
        if (prevKeyEnc !== null) {
          if (encKey.length < prevKeyEnc.length) {
            err('map keys are not in canonical order');
          }
          if (encKey.length === prevKeyEnc.length) {
            for (let j = 0; j < encKey.length; j += 1) {
              const diff = (encKey[j] ?? 0) - (prevKeyEnc[j] ?? 0);
              if (diff < 0) {
                err('map keys are not in canonical order');
              }
              if (diff > 0) {
                break;
              }
            }
          }
        }
        if (map.has(keyValue)) {
          err('duplicate map key');
        }
        map.set(keyValue, decodeValue(dec));
        prevKeyEnc = encKey;
      }
      return map;
    }
    case 6: {
      const tag = readLength(dec, additional);
      const body = decodeValue(dec);
      if (tag === TAG_REYBEAM_BIGINT) {
        if (typeof body === 'bigint') {
          return body;
        }
        if (typeof body === 'number' && Number.isInteger(body)) {
          return BigInt(body);
        }
        err('reybeam bigint tag requires integer payload');
      }
      err(`unsupported CBOR tag ${tag}`);
    }
    case 7:
      if (additional === 20) {
        return false;
      }
      if (additional === 21) {
        return true;
      }
      if (additional === 22) {
        return null;
      }
      if (additional >= 25 && additional <= 27) {
        return readFloat(dec, additional);
      }
      err('unsupported simple or float value');
    default:
      err('invalid CBOR major type');
  }
}

export function decodeCanonicalCbor(bytes: Uint8Array): CborValue {
  const dec: Decoder = { bytes, offset: 0 };
  const value = decodeValue(dec);
  if (dec.offset !== bytes.length) {
    err('trailing CBOR data');
  }
  return value;
}

export function cborMap(entries: Record<string, CborValue>): CborMap {
  return new Map(Object.entries(entries));
}