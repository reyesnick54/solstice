/**
 * Deterministic length-prefixed canonical encoding for SFF 3.0 commitments.
 * Hash inputs are canonical bytes — never JSON.stringify of live objects.
 */

const MAX_UTF8_BYTES = 65_536;
const MAX_RECORD_FIELDS = 512;

function utf8Bytes(value: string): Buffer {
  if (typeof value !== 'string') {
    throw new TypeError('canonical UTF-8 field must be a string');
  }
  const buf = Buffer.from(value, 'utf8');
  if (buf.length > MAX_UTF8_BYTES) {
    throw new RangeError('canonical UTF-8 field exceeds 64KiB');
  }
  return buf;
}

function lengthPrefixed(chunk: Buffer): Buffer {
  if (chunk.length > 0xffff) {
    throw new RangeError('canonical chunk exceeds 65535 bytes');
  }
  const len = Buffer.alloc(2);
  len.writeUInt16BE(chunk.length);
  return Buffer.concat([len, chunk]);
}

function tagByte(tag: number): Buffer {
  if (tag < 0 || tag > 255) {
    throw new RangeError('canonical tag out of range');
  }
  return Buffer.from([tag]);
}

const TAG_NULL = 0;
const TAG_BOOL_FALSE = 1;
const TAG_BOOL_TRUE = 2;
const TAG_UTF8 = 3;
const TAG_INT_DECIMAL = 4;
const TAG_ARRAY = 5;
const TAG_RECORD = 6;

export type CanonicalValue =
  | null
  | boolean
  | string
  | readonly CanonicalValue[]
  | { readonly [key: string]: CanonicalValue };

export function encodeCanonicalValue(value: CanonicalValue): Buffer {
  if (value === null) {
    return tagByte(TAG_NULL);
  }
  if (typeof value === 'boolean') {
    return tagByte(value ? TAG_BOOL_TRUE : TAG_BOOL_FALSE);
  }
  if (typeof value === 'string') {
    return Buffer.concat([tagByte(TAG_UTF8), lengthPrefixed(utf8Bytes(value))]);
  }
  if (Array.isArray(value)) {
    const parts = [tagByte(TAG_ARRAY), lengthPrefixed(Buffer.from([value.length & 0xff, (value.length >> 8) & 0xff]))];
    for (const item of value) {
      parts.push(encodeCanonicalValue(item));
    }
    return Buffer.concat(parts);
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort();
    if (keys.length > MAX_RECORD_FIELDS) {
      throw new RangeError('canonical record exceeds field limit');
    }
    const parts = [
      tagByte(TAG_RECORD),
      lengthPrefixed(Buffer.from([keys.length & 0xff, (keys.length >> 8) & 0xff])),
    ];
    for (const key of keys) {
      parts.push(lengthPrefixed(utf8Bytes(key)));
      parts.push(encodeCanonicalValue(value[key] as CanonicalValue));
    }
    return Buffer.concat(parts);
  }
  if (typeof value === 'bigint') {
    return Buffer.concat([tagByte(TAG_INT_DECIMAL), lengthPrefixed(utf8Bytes(value.toString()))]);
  }
  if (typeof value === 'number') {
    throw new TypeError('canonical encoding forbids IEEE-754 number fields in authoritative objects');
  }
  throw new TypeError(`unsupported canonical value type: ${typeof value}`);
}

export function protocolRecordToCanonical(value: Record<string, unknown>): CanonicalValue {
  const out: Record<string, CanonicalValue> = {};
  for (const key of Object.keys(value).sort()) {
    out[key] = normalizeCanonicalField(value[key]);
  }
  return out;
}

function normalizeCanonicalField(value: unknown): CanonicalValue {
  if (value === null) {
    return null;
  }
  if (typeof value === 'boolean' || typeof value === 'string') {
    return value;
  }
  if (typeof value === 'bigint') {
    return value.toString();
  }
  if (typeof value === 'number') {
    throw new TypeError('protocol record contains forbidden number field');
  }
  if (Array.isArray(value)) {
    return value.map((item) => normalizeCanonicalField(item));
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const out: Record<string, CanonicalValue> = {};
    for (const key of Object.keys(obj).sort()) {
      out[key] = normalizeCanonicalField(obj[key]);
    }
    return out;
  }
  throw new TypeError('protocol record contains unsupported field type');
}