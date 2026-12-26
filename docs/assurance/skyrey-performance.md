# SkyRey performance (Wave 11 / P11.4)

Engineering targets for the civic stack, measured with synthetic data from deterministic generators.
They are **not promises to customers**. Targets and measured values are in
[`skyrey-performance-targets.json`](./skyrey-performance-targets.json); the suite is
`packages/civic-integrity/src/assurance/performance.ts`, run through `scripts/sunrey-bench.mjs`.

```bash
npm run sunrey-bench -- skyrey --profile PERF_SMOKE   # 2% of full scale, generous budgets (PR CI)
npm run sunrey-bench -- skyrey --profile PERF_FULL    # full scale against the targets (nightly)
```

## Measured (one local PERF_FULL run)

Hardware: 2 vCPU Linux container, Node 22.23.5, 26 Dec 2026. Not the CI reference runner.

| Target | Full scale | Budget | Measured | Peak RSS | Result |
| --- | --- | --- | --- | --- | --- |
| `claim_engine_batch` — batch root over proposal records | 5,000 records | 60 s | 0.10 s | 195 MiB | within budget |
| `verification_assignment` — 2,000 claims × 5,000 verifiers, k = 7, with assignments root | 2,000 claims | 120 s | 58.8 s | 379 MiB | within budget |
| `export_rebuild_as_of` — export + rebuildAsOf | 1,000,000 records | 15 min, 2 GiB | 29.8 s | 1,437 MiB | within budget |
| `wise_split` — one epoch emission | 100,000 pseudonyms | 5 s | 0.17 s | 219 MiB | within budget |
| `event_stream_replay` — clients replaying from sequence 0 with digest checks | 1,000 clients | 60 s | 0.38 s | 186 MiB | within budget |
| `testimony_seal_split` — AES-256-GCM seal of 1 MiB + 3-of-5 key split | 1 testimony | 200 ms | 61 ms | 195 MiB | within budget |
| `testimony_key_recombination` — 3-of-5 data-key recombination | 10,000 testimonies | 5 min | 0.82 s | 181 MiB | within budget |

## What was changed

- **Export rebuild memory.** The first full run of `export_rebuild_as_of` peaked at 2,575 MiB, over the
  2 GiB target, because `rebuildAsOf` needed the whole export as one string. `rebuildAsOfFromLines`
  (`packages/civic-integrity/src/verifiers/index.ts`) now reads lines one at a time and `rebuildAsOf`
  delegates to it; the synthetic export is yielded lazily. Peak RSS fell to 1,437 MiB, and the graph
  snapshot digest is unchanged (`6cbe066c…`); `tests/skyrey-performance.test.ts` checks the two paths
  give identical results.

## What is not measured yet

| Target | Why |
| --- | --- |
| Measures: 500 subjects × 12 domains, Bayesian lens, 256 draws, under 10 min | needs a synthetic 500-subject measure store generator; the Wave 8 fixtures hold three subjects |
| Integrity API: p95 < 150 ms, p99 < 400 ms at 200 req/s over 1,000,000 graph records | needs a 1,000,000-record integrity read store; the read handlers serve the fixture catalog only |
| Verification epoch beyond assignment (ballot tally, gate, epoch root at full scale) | the gate needs a full synthetic epoch (verifiers, ballots, trusted core); the workload covers assignment only |

These are tracked as finding `SKY-F-024` in `docs/assurance/skyrey-findings.json`.

## Limits

- One run on one machine; numbers vary with hardware and load.
- The claim-engine workload measures batch-root construction, not model inference.
- The testimony workloads measure the cryptographic path in one process; production quorum
  aggregation needs custodian-held enclaves or MPC (finding `SKY-F-021`).
