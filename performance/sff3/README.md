# SFF3-059 — SFF 3.0 performance and security qualification

Reproducible benchmarks for ATLAS, PRISM, NEXUS, Helios, and canonical
financial paths. Composes Wave 6 `qualify:performance` suites without
creating a second blockchain benchmark owner.

Results are **ENGINEERING_MEASUREMENT** values, not contractual SLAs.

```bash
# Full qualification (may include API preview server)
npm run qualify:sff3

# CI-sized profile (skips full API harness)
npm run qualify:sff3 -- --profile ci

# Bounded regression checks
npm run test:sff3-performance-regression
```

Artifacts: `performance/sff3/results/sff3-059-<timestamp>/qualification.json`

See `docs/sff3/sff3-059-performance-security-qualification.md`.