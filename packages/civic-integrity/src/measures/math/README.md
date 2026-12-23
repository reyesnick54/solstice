# Civic measures fixed math (P8.3)

Integer-only transcendental kernel and deterministic samplers for Wave 8 lenses. All
intermediate accumulation uses wide `bigint` fractions; published values are Q32 with
floor rounding.

## Layout

- `kernel.ts` — `qln`, `qexp`, `qpow` with Q512 internal series
- `uopen.ts` — open-unit uniform draws in Q32
- `samplers.ts` — Marsaglia polar normal, Gamma (Marsaglia–Tsang), Beta
- `vectors.json` — golden vectors (regenerate via `tools/civic-math-vectors/generate.py`)

## Benchmark

From `packages/civic-integrity`:

```bash
node --experimental-strip-types --disable-warning=ExperimentalWarning scripts/benchmark-beta.mjs
```

The reference workload draws `Beta(20, 8)` in Q32 (`alpha = q(20,1)`, `beta = q(8,1)`)
100,000 times with a pinned `DetRng` seed. Example cloud-agent timing: about 21.8s total
(~218µs per draw); rerun locally on your CPU for comparisons.