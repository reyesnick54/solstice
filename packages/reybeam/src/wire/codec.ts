/**
 * Deterministic length-prefixed codec for ReyBeam Wave 0 wire bytes.
 * Field order is fixed; integers are unsigned big-endian; strings are UTF-8 with u32 length.
 */

export function encodeU8(value: number): Buffer {
  if (value < 0 || value > 255 || !Number.isInteger(value)) {
    throw new TypeError('u8 out of range');
  }
  return Buffer.from([value]);
}

export function encodeU32(value: number): Buffer {
  const out = Buffer.alloc(4);
  out.writeUInt32BE(value >>> 0);
  return out;
}

export function encodeU64(value: bigint): Buffer {
  if (value < 0n) {
    throw new TypeError('u64 cannot be negative');
  }
  const out = Buffer.alloc(8);
  out.writeBigUInt64BE(value);
  return out;
}

export function encodeBytes(value: Uint8Array): Buffer {
  return Buffer.concat([encodeU32(value.length), Buffer.from(value)]);
}

export function encodeString(value: string): Buffer {
  return encodeBytes(Buffer.from(value, 'utf8'));
}

export function encodeOptionalString(value: string | null): Buffer {
  if (value === null) {
    return encodeU8(0);
  }
  return Buffer.concat([encodeU8(1), encodeString(value)]);
}

export function encodeOptionalFixedHashHex(value: string | null): Buffer {
  if (value === null) {
    return encodeU8(0);
  }
  if (!/^[0-9a-f]{64}$/.test(value)) {
    throw new TypeError('parent beam id must be 32-byte SHA-256 hex');
  }
  return Buffer.concat([encodeU8(1), Buffer.from(value, 'hex')]);
}