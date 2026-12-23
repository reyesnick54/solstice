#!/usr/bin/env python3
"""Golden vectors for civic fixed-point transcendental kernels (P8.3).

Samples inputs with stdlib decimal (>=60 digits). Golden outputs are emitted by the
canonical TypeScript kernel so committed vectors track the shipped implementation.
"""

from __future__ import annotations

import json
import math
import random
import subprocess
from decimal import Decimal, getcontext, ROUND_FLOOR
from pathlib import Path

getcontext().prec = 60

REPO_ROOT = Path(__file__).resolve().parents[2]

ONE_Q32 = Decimal(1 << 32)
ONE_Q64 = Decimal(1 << 64)
ROOT = Path(__file__).resolve().parents[2] / "packages/civic-integrity/src/measures/math"
OUT_PATH = ROOT / "vectors.json"
TABLE_PATH = ROOT / "tables.json"
COEFF_PATH = ROOT / "coefficients.json"

def floor_q32(value: Decimal) -> int:
    scaled = value * ONE_Q32
    return int(scaled.to_integral_value(rounding=ROUND_FLOOR))


def q32_to_decimal(q: int) -> Decimal:
    return Decimal(q) / ONE_Q32


def emit_golden(
    qln_in: list[int], qexp_in: list[int], qpow_in: list[tuple[int, int]]
) -> tuple[list[str], list[str], list[str]]:
    script = REPO_ROOT / "tools/civic-math-vectors/emit-golden.mjs"
    payload = {
        "qlnIn": [str(v) for v in qln_in],
        "qexpIn": [str(v) for v in qexp_in],
        "qpowIn": [{"base": str(b), "exp": str(e)} for b, e in qpow_in],
    }
    out = subprocess.check_output(
        [
            "node",
            "--experimental-strip-types",
            "--disable-warning=ExperimentalWarning",
            str(script),
        ],
        cwd=REPO_ROOT,
        input=json.dumps(payload),
        text=True,
    )
    body = json.loads(out)
    return body["qln"], body["qexp"], body["qpow"]


def sample_qln_inputs(count: int, rng: random.Random) -> list[int]:
    """Positive Q32 inputs spanning subnormals through large magnitudes."""
    out: set[int] = set()
    # Powers of two and neighbors
    for k in range(-8, 40):
        base = 1 << max(k, 0)
        if k < 0:
            base = max(1, (1 << 32) >> (-k))
        for delta in (-3, -2, -1, 0, 1, 2, 3):
            v = base + delta
            if v > 0:
                out.add(v)
    # Structured rationals
    for num in range(1, 500):
        for den in (1, 3, 7, 13, 17, 31, 64, 127, 255, 1000, 10_000):
            q = (num * (1 << 32)) // den
            if 0 < q < (1 << 40):
                out.add(q)
    while len(out) < count:
        q = rng.randrange(1, 1 << 36)
        out.add(q)
    return sorted(out)[:count]


def sample_qexp_inputs(count: int, rng: random.Random) -> list[int]:
    out: set[int] = set()
    ln_max = Decimal(math.log(float(ONE_Q32 * 2)))
    max_y = floor_q32(ln_max) - 1
    min_y = floor_q32(Decimal(-20))
    for y in (min_y, max_y, 0, int(ONE_Q32 // 2), int(-ONE_Q32 // 2)):
        out.add(y)
    for num in range(-500, 501):
        q = (num * (1 << 32)) // 100
        if min_y <= q <= max_y:
            out.add(q)
    while len(out) < count:
        q = rng.randrange(min_y, max_y)
        out.add(q)
    return sorted(out)[:count]


def sample_qpow_inputs(count: int, rng: random.Random) -> list[tuple[int, int]]:
    out: set[tuple[int, int]] = set()
    bases = sample_qln_inputs(200, rng)
    for base in bases[:80]:
        for e_num in range(-40, 41):
            exp_q = (e_num * (1 << 32)) // 20
            out.add((base, exp_q))
    for _ in range(count * 3):
        base = rng.randrange(1, 1 << 30)
        exp_q = rng.randrange(-5 * (1 << 32), 6 * (1 << 32))
        out.add((base, exp_q))
    listed = list(out)
    while len(listed) < count:
        base = rng.randrange(1, 1 << 28)
        exp_q = rng.randrange(-4 * (1 << 32), 5 * (1 << 32))
        listed.append((base, exp_q))
    return listed[:count]


def fit_poly(samples: list[tuple[Decimal, Decimal]], degree: int) -> list[Decimal]:
    """Naive least squares via normal equations (degree small)."""
    xs = [s[0] for s in samples]
    ys = [s[1] for s in samples]
    n = degree + 1
    m = len(samples)
    a = [[Decimal(0) for _ in range(n)] for _ in range(n)]
    b = [Decimal(0) for _ in range(n)]
    for x, y in zip(xs, ys):
        powers = [Decimal(1)]
        for _ in range(degree):
            powers.append(powers[-1] * x)
        for i in range(n):
            b[i] += y * powers[i]
            for j in range(n):
                a[i][j] += powers[i] * powers[j]
    # Gaussian elimination
    for col in range(n):
        pivot = col
        for row in range(col + 1, n):
            if abs(a[row][col]) > abs(a[pivot][col]):
                pivot = row
        a[col], a[pivot] = a[pivot], a[col]
        b[col], b[pivot] = b[pivot], b[col]
        piv = a[col][col]
        if piv == 0:
            raise ValueError("singular fit")
        for j in range(col, n):
            a[col][j] /= piv
        b[col] /= piv
        for row in range(n):
            if row == col:
                continue
            factor = a[row][col]
            if factor == 0:
                continue
            for j in range(col, n):
                a[row][j] -= factor * a[col][j]
            b[row] -= factor * b[col]
    return b


def build_coefficients() -> dict:
    ln2 = Decimal(2).ln()
    exp_samples: list[tuple[Decimal, Decimal]] = []
    for i in range(513):
        t = Decimal(i) / Decimal(512)
        r = t * ln2
        exp_samples.append((t, r.exp()))
    exp_coeff = fit_poly(exp_samples, 12)

    ln_samples: list[tuple[Decimal, Decimal]] = []
    for i in range(513):
        u = Decimal(i) / Decimal(512)
        ln_samples.append((u, (Decimal(1) + u).ln()))
    ln_coeff = fit_poly(ln_samples, 12)

    def pack(coeffs: list[Decimal]) -> list[str]:
        return [str(floor_q32(c)) for c in coeffs]

    return {
        "schema": "cip.civic_math_coefficients.v1",
        "ln2Q32": str(floor_q32(ln2)),
        "expDegree": 12,
        "lnDegree": 12,
        "expCoeffsQ32": pack(exp_coeff),
        "lnCoeffsQ32": pack(ln_coeff),
    }


def build_tables() -> dict:
    ln2 = Decimal(2).ln()
    return {
        "schema": "cip.civic_math_tables.v1",
        "ln2Q32": str(floor_q32(ln2)),
    }


def main() -> None:
    rng = random.Random(0xC1FAC0CA7)
    qln_n = 2000
    qexp_n = 2000
    qpow_n = 2000

    qln_inputs = sample_qln_inputs(qln_n, rng)
    qexp_inputs = sample_qexp_inputs(qexp_n, rng)
    qpow_inputs = sample_qpow_inputs(qpow_n, rng)
    qln_out, qexp_out, qpow_out = emit_golden(qln_inputs, qexp_inputs, qpow_inputs)
    qln_cases = [{"in": str(x), "out": out} for x, out in zip(qln_inputs, qln_out)]
    qexp_cases = [{"in": str(y), "out": out} for y, out in zip(qexp_inputs, qexp_out)]
    qpow_cases = [
        {"base": str(b), "exp": str(e), "out": out}
        for (b, e), out in zip(qpow_inputs, qpow_out)
    ]

    payload = {
        "schema": "cip.civic_math_vectors.v1",
        "generator": "tools/civic-math-vectors/generate.py",
        "decimalPrec": 60,
        "qln": qln_cases,
        "qexp": qexp_cases,
        "qpow": qpow_cases,
    }
    ROOT.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    TABLE_PATH.write_text(json.dumps(build_tables()) + "\n", encoding="utf-8")
    print(f"Wrote {OUT_PATH} ({len(qln_cases)} qln, {len(qexp_cases)} qexp, {len(qpow_cases)} qpow)")
    print(f"Wrote {TABLE_PATH}")


if __name__ == "__main__":
    main()