# SkyRey Wave 6 — Proof-of-Bridged-Verification (PoBV, CIP layer L3)

**Legal review state:** `RESEARCH_REQUIRED`. Simulation and testnet only.
**Credential mode:** `SIMULATION_ISSUER_LINKABLE` (BBS+ and blind vouchers are Wave 7; measures and lenses are Wave 8).

Wave 6 lets verifiers rate institutional claims through sealed ballots, weighs them by earned track records, requires
agreement that bridges viewpoints, caps any coordinated group's influence, and pays honest probabilistic answers
through the existing SkyRey emission. Rewards use only `SettledWork` → WISE (`skyrey.emission.params.testnet.v3`) →
settlement anchor → `EMIT_EPOCH`. No new transaction type.

## Pipeline (one verification epoch)

| Step | Code | What it does |
| --- | --- | --- |
| Beacon | `verification/beacon.ts` | Epoch seed from a finalized chain block (`loadChainBeaconSource`, injected `get`) |
| Pseudonyms | `verification/identity.ts` | Per-epoch pseudonym, per-claim nullifier, stable `recordPseudonym` for track records |
| Assignment | `verification/assignment.ts` | Blind claim bundles ranked by the full 256-bit beacon digest (A4) |
| Ballots | `verification/ballots.ts` | Commit carries only the digest and nullifier; reveal checks claim, epoch, rating and p (A5) |
| Track records | `verification/track-record.ts`, `gold-tasks.ts` | Wilson lower bound of gold and settled-live accuracy; this is the only weight (I1) |
| Trusted core | `verification/trusted-core.ts` | Members with ≥ 30 resolved items and Wilson ≥ 0.60; genesis list until enough qualify |
| Bridging | `verification/bridging.ts` | Core model `r ≈ mu + b_v + b_c + f_v·f_c`, then fold-in of everyone else (A6, A6b) |
| Collusion | `verification/collusion.ts` | Excess agreement and correlated surprise → clusters; cluster cap γ and issuer cap ι (A8) |
| Gate | `gate/runtime.ts` | C1–C6, then the sole `GateDecision` constructor in `src/gate` (I5) |
| Epoch root | `verification/epoch-root.ts` | 11 ordered components, replayable Merkle root, `verification_epoch_root.v1` anchor payload |
| Settlement | `verification/settlement.ts` | Brier ΔR on capped weights, levels, NON_REVEAL penalty, WISE emission |
| Bonds | `verification/bonds.ts` | Challenge bond release by escrow unlock; forfeiture pending a chain burn rule |
| Simulator | `verification/simulator/` | Adversarial scenario matrix and release report |

Conversion rule for settlement: `workMinor = floor(ΔR_Q32 × 10^6 / 2^32)` (one ΔR point is 10^6 minor units of the
6-decimal SkyRey coin). Contributions per epoch pseudonym equal the WISE work total exactly.

## Parameters (`skyrey.verification.params.testnet.v1`, ADR-0053 §8)

β+ 0.40 · θ 0.67 · δ 0.25 (cross-viewpoint dispersion) · quorum 15 · γ 0.15 (per-cluster cap) · ι 0.10 (per-issuer cap)
· challenge window 14 days · trusted-core threshold 0.60.

## Adversarial release gate (P6.10)

Every parameter set ships with a reproducible report (`buildAdversarialReleaseReport`, record kind
`sunrey.civic_integrity.pobv_adversarial_report.v1`). Scenarios: Sybil swarm on one issuer, brigades at 10%, 20% and
30% that farm reputation on gold tasks, and slow infiltration (honest for four epochs, then attack). Two honest camps of
18; half of camp A sincerely believes each false target claim. Every scenario runs through `runVerificationEpochGate`
and `settleEpoch`; the simulator has no gate of its own.

Floors (a set that misses any floor is blocked): zero false corroborations of target claims at 10% and 20%; at most
20‰ honest verifiers flagged; at 30%, attacker emission share no higher than attacker honest-work share; and, added to
the spec, at least 500‰ of true bridged claims corroborated (otherwise a set that corroborates nothing would pass).

### Result for `skyrey.verification.params.testnet.v1`: BLOCKED

| Scenario | False corroboration | True bridged corroborated | Honest flagged | Attacker weight after caps |
| --- | --- | --- | --- | --- |
| sybil_swarm | 0‰ | 0‰ | 1000‰ | 0‰ |
| brigade_10 | 0‰ | 0‰ | 972‰ | 0‰ |
| brigade_20 | 0‰ | 0‰ | 972‰ | 0‰ |
| brigade_30 | 0‰ | 0‰ | 944‰ | 37‰ |
| slow_infiltration | 0‰ | 0‰ | 1000‰ | 0‰ |

The zero false-corroboration rates are not a safety result: nothing corroborates. Two causes, both in the algorithms
as specified, not in the simulator:

1. **β+ is measured against the global mean.** The bridged intercept `b_c` is relative to `mu`. With true bridged
   claims rated yes by ~90% of everyone and false partisan claims in the same epoch, `b_c` lands at 0.20–0.36, below
   β+ = 0.40, even with no attackers and collusion detection switched off. β+ needs recalibrating (or restating as an
   absolute level `mu + b_c`) before any set can ship.
2. **Correlated surprise over-flags honest verifiers.** With ~8 shared claims per pair, `minCoSurprise = 2` and
   `tauSurprise = 0.15` join any two honest verifiers who are both surprised on two claims. Honest disagreement inside a
   camp (half of camp A believes a false claim) is enough, and union-find chains almost everyone into one cluster.

Also found and fixed while building the simulator: the joint γ/ι caps can be infeasible (a cluster that holds every
verifier of several issuers leaves the rest unable to carry 1 − γ without breaking ι). The iteration then decayed to
zero or never terminated, which crashed the epoch. Now the cluster cap stays binding, the issuer cap is skipped and
recorded (`issuerCapApplied = false`, part of the collusion digest), and if clusters cover every weighted verifier
with caps summing below one, every weight is zero.

Floors are never weakened to pass. A new parameter set must be proposed, run through this report and pass.

## P7.1 release gate — `skyrey.verification.params.testnet.v2`

Wave 7 (P7.1) adds a version-selected path: rolling trusted-core training (`fitRollingCoreBridging`),
C4 on absolute bridged level `mu + b_c` with `lambdaPlus` / `lambdaMinus`, viewpoint dead zone `phiMin` for
dispersion, chance-corrected collusion in Q32.32, and a realistic simulator (`runScenarioV2`,
`CI_SCENARIO_MATRIX_V2`). **testnet.v1 remains frozen**; legacy epochs replay to the same roots (I6).

| Scenario (v2 matrix) | False corroboration | True bridged corroborated | Honest flagged | Notes |
| --- | --- | --- | --- | --- |
| no_attack | 0‰ | 550–700‰ | 0–22‰ | held-out seeds |
| sybil_swarm | 0‰ | 900–950‰ | 0‰ | |
| brigade_10 | 0‰ | 550–600‰ | 0–44‰ | held-out peak 22‰ after `minShared=10` |
| brigade_20 | 0‰ | 500–550‰ | 0‰ | |
| brigade_30 | 0–50‰ | 600–650‰ | 0‰ | emission floor passes |
| slow_infiltration | 0‰ | 750‰ | 0‰ | infiltrators do not sabotage bridged claims |
| counter_partisan_brigade | 0‰ | 800–850‰ | 0‰ | |

### Result for `skyrey.verification.params.testnet.v2`: **PASS** (training and held-out seeds)

Calibrated fields (ADR-0053 §8 amendment): `lambdaPlus` 0.28 · `lambdaMinus` 0.38 · `theta` 0.60 · `delta` 0.18 ·
`phiMin` 0.05 · `collusionZ` 3.0 · `collusionMinShared` 10 · `coreWindowEpochs` 4 · `ratingNoisePerMille` 15.

Search grid (≤144 points): see `POBV_V2_CALIBRATION_GRID` in
`packages/civic-integrity/src/verification/simulator/calibration.ts`.

## Open items

- On-chain forfeiture of a failed challenge bond needs a protocol-authorised burn of an escrow lock (a new native-asset rule).
- PostgreSQL ballot store adapter (P6.3) and Vault sealing of beacon records and epoch roots.
- Anchoring transactions for ballot commitments, reveals and epoch roots are built as payloads; emitting them on the testnet chain is not wired yet.
