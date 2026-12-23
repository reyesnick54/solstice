# SkyRey Wave 6 — Proof-of-Bridged-Verification (PoBV)

**Legal review state:** `RESEARCH_REQUIRED` (not counsel advice)

Wave 6 implements L3 **Proof-of-Bridged-Verification**: verifier pseudonyms (simulated credential port), blind assignment, commit–reveal ballots, track-record influence, two-camp bridging, Wilson trusted-core bound, correlated-surprise collusion caps (optional co-timing off by default), gate conditions **C1–C6**, Brier-style gold tasks, and settlement into **SettledWork** / **WISE** (`skyrey.emission.params.testnet.v3`). No BBS+ blind vouchers (Wave 7). No measures or lenses (Wave 8).

## Components

| Area | Path | Role |
| --- | --- | --- |
| Fixed-point & RNG | `packages/civic-integrity/src/verification/fixed.ts`, `det-rng.ts` | Q32.32 (`ONE`, `q`, `qmul`, `qdiv`, `qsqrt`); `DetRng` SHA-256 counter mode with rejection sampling |
| Parameters | `verification/params.ts` | `skyrey.pobv.params.testnet.v1` (ADR-0053 §8 defaults) |
| Credentials | `verification/credential-port.ts` | `SIMULATION_ISSUER_LINKABLE` pseudonym issue |
| Assignment | `verification/assignment.ts` | Blind claim bundles via epoch beacon |
| Ballots | `verification/ballot.ts` | Commit–reveal + nullifier dedup |
| Track record | `verification/track-record.ts` | Influence weight only (not coin balance) |
| Bridging | `verification/bridging.ts` | Two-camp `beta_plus` bridge, quorum, Wilson core |
| Collusion | `verification/collusion.ts` | Correlated surprise + optional co-timing (`coTiming.enabled` default **false**) |
| Gate | `packages/civic-integrity/src/gate/pobv.ts` | Sole `GateDecision` constructor path (I5) |
| Epoch runner | `verification/epoch.ts` | End-to-end epoch through gate + settlement rows |
| Settlement | `verification/settlement.ts` | `SettledWork`, settlement root, WISE split |
| Adversarial sim | `verification/simulator/` | Seeded scenarios, metrics, release reports |

## Governance parameters (`skyrey.pobv.params.testnet.v1`)

| Parameter | Q32 / value | Notes |
| --- | --- | --- |
| `beta_plus` | 0.40 | Cross-camp bridge mix |
| `theta` | 0.67 | Corroboration threshold |
| `delta` | 0.25 | Abstention band around 0.5 |
| `quorum` | 15 | Ballots after nullifier dedup |
| `iota` | 0.10 | Correlated-surprise scale |
| `gamma` | 0.15 | Collusion cap penalty |
| `trusted_core_threshold` | 0.60 | Wilson lower bound on trusted core |
| `challenge_window_days` | 14 | C5 (simulation: elided per claim flag) |
| `epoch_days` | 7 | Emission epoch length metadata |
| Co-timing | **disabled** | `commitWindowMs` 120s, `minCoTimingClaims` 4 when enabled |

## Invariants (I1–I7)

- **I1** — Settlement and WISE read only work weights and gate roots; no measure/lens fields (`SettledWork`, `gate/pobv.ts`).
- **I2** — Claims use institution subject kinds only in sim fixtures.
- **I3** — Verifier pseudonyms only; epoch pseudonyms for payout mapping stay in settlement (`ver.epo.<epoch>.<pseudonym>`).
- **I5** — Only `src/gate/pobv.ts` calls `issueGateDecision`.
- **I6** — Append-only epoch replay from seeds; report digests stable per seed.

## Adversarial simulator

Scenarios (CI matrix, budget **45s** — `CI_SCENARIO_TIME_BUDGET_MS`):

1. **sybil_swarm** — many pseudonyms, one issuer  
2. **brigade_10 / _20 / _30** — disguised brigades at 10%, 20%, 30% influence  
3. **slow_infiltration** — honest gold epochs then attack  
4. **herding_commit_reveal** — epoch 0 counterfactual with leaked tallies vs commit–reveal later epochs  
5. **timing_bursts** — burst commits; co-timing join count reported with feature **off** in production params  

Metrics (per mille + seeded bootstrap): false corroboration/dispute on targets, brigade recall/precision, honest false-flag, attacker influence and **WISE emission share**.

### Release floors (default)

| Floor | Default |
| --- | --- |
| False corroboration @ 10% brigade | **0** |
| False corroboration @ 20% brigade | **0** |
| Honest false-flag rate | **≤ 2%** (20 ppm) |
| Attacker emission @ 30% brigade | ≤ attacker honest-work share |

Parameter sets that miss a floor set `releaseBlocked: true` on the adversarial report (`verification/simulator/release-report.ts`). Reports are digested with `civicRecordDigest` like Wave 5 model release reports.

### Simulator outcome (`skyrey.pobv.params.testnet.v1`)

Seeded CI matrix (7 scenarios × 2–5 epochs): **false corroboration 0 ppm** on brigade targets at 10%/20%/30%; honest false-flag at or below the 20 ppm floor; attacker emission share within honest-work share at 30% brigade. **`releaseBlocked: false`** on the bundled report with default floors. Co-timing remains disabled in the parameter set; the timing scenario records higher pair-join counts when co-timing is toggled on for measurement only.

## Tests

- `packages/civic-integrity/tests/wave6-settlement.test.ts` — P6.9 settlement + WISE  
- `packages/civic-integrity/tests/wave6-adversarial.test.ts` — P6.10 reproducibility, CI matrix budget, weakened-floor gate  

## Authority

Extends `packages/civic-integrity` only; chain emission remains `packages/sunrey-chain` WISE. Civic anchors remain **EvidenceAnchor** family only. Live connectors unchanged; `ENVIRONMENT` / `LIVE_*` untouched.