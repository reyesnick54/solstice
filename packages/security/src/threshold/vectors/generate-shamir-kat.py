#!/usr/bin/env python3
"""Reference Shamir GF(2^8) / 0x11B vectors for packages/security threshold tests."""
# Field ops match shamir-gf256.ts (Vault-style byte-wise Shamir).

MOD = 0x11B


def gf_mul(a: int, b: int) -> int:
    a &= 0xFF
    b &= 0xFF
    result = 0
    for _ in range(8):
        if b & 1:
            result ^= a
        carry = a & 0x80
        a = (a << 1) & 0xFF
        if carry:
            a ^= MOD
        b >>= 1
    return result & 0xFF


def gf_add(a: int, b: int) -> int:
    return (a ^ b) & 0xFF


def gf_inv(a: int) -> int:
    if a == 0:
        raise ValueError("inv(0)")
    v = a
    result = v
    for _ in range(6):
        result = gf_mul(result, result)
        result = gf_mul(result, v)
    result = gf_mul(result, result)
    result = gf_mul(result, v)
    return result & 0xFF


def eval_poly(coeffs, x: int) -> int:
    result = 0
    xp = 1
    for c in coeffs:
        result = gf_add(result, gf_mul(c, xp))
        xp = gf_mul(xp, x)
    return result


def split(secret: bytes, threshold: int, n: int, rng_bytes: bytes):
    shares = []
    offset = 0
    per_byte_coeffs = []
    for byte in secret:
        coeffs = [byte]
        for _ in range(threshold - 1):
            coeffs.append(rng_bytes[offset])
            offset += 1
        per_byte_coeffs.append(coeffs)
    for x in range(1, n + 1):
        y = bytes(eval_poly(coeffs, x) for coeffs in per_byte_coeffs)
        shares.append((x, y))
    return shares


def combine_at_zero(shares, index: int) -> int:
    result = 0
    for j, (xj, yj) in enumerate(shares):
        num = 1
        den = 1
        for m, (xm, _) in enumerate(shares):
            if m == j:
                continue
            num = gf_mul(num, xm)
            den = gf_mul(den, gf_add(xj, xm))
        term = gf_mul(yj[index], gf_mul(num, gf_inv(den)))
        result = gf_add(result, term)
    return result


def combine(shares):
    length = len(shares[0][1])
    return bytes(combine_at_zero(shares, i) for i in range(length))


if __name__ == "__main__":
    secret = bytes([0xDE, 0xAD, 0xBE, 0xEF])
    rng = bytes(range(12))
    shares = split(secret, 3, 5, rng)
    rebuilt = combine(shares[:3])
    assert rebuilt == secret
    print("secret_hex:", secret.hex())
    print("shares:")
    for x, y in shares:
        print(f"  x={x} y={y.hex()}")
    print("rebuilt_3:", rebuilt.hex())