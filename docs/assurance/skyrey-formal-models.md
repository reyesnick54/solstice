# SkyRey formal models (Wave 11 / P11.3)

**Claim language:** model checked within stated bounds. This is not whole-system verification.

All SkyRey models live in the one SunRey Chain formal registry,
`packages/sunrey-chain/formal/registry/formal-model-registry.json`, next to the chain models. There is no
second registry.

| Model | TLA+ module | Executable twin | Properties |
| --- | --- | --- | --- |
| `CIVIC_CLAIM_STATUS` | `formal/tla/CivicClaimStatus.tla` | `src/formal/models/civic-claim-status.ts` | only a gate decision changes status after intake (I5); no edge outside the allowed table; terminal states stay terminal except through challenge or new evidence; every rebuttal reaches a gate decision (I7); history append-only (I6) |
| `SKYREY_EMISSION` | `formal/tla/SkyReyEmission.tla` | `src/formal/models/skyrey-emission.ts` | `E_e = min(Cap_e, φ·W_e)` in integers; total issued never exceeds the schedule; emission only from settled work; no epoch emits twice; epochs monotonic; split conserves the total |
| `SCORE_BLINDNESS_I1` | `formal/tla/ScoreBlindnessI1.tla` | `src/formal/models/score-blindness-i1.ts` | two worlds that differ only in measure and lens outputs keep identical money state at every step (I1) |
| `TESTIMONY_QUORUM` | `formal/tla/TestimonyQuorum.tla` | `src/formal/models/testimony-quorum.ts` | fewer than three shares never rebuild a key; no jurisdiction or SunRey alone holds three; the vault is never usable outside simulation |

Paths are under `packages/sunrey-chain/`.

## How the models stay tied to the code

`tests/skyrey-formal.test.ts`:

- compares the `CIVIC_CLAIM_STATUS` transition table with `packages/civic-integrity/src/status/transitions.ts`
  (`ALLOWED_TRANSITIONS`) and fails on any difference (a mutated table is shown to fail);
- checks the `SKYREY_EMISSION` arithmetic against `computeEmissionMinor` in
  `packages/sunrey-chain/src/skyrey/emission/emission-computation.ts` on bounded inputs;
- replays Wave 3, 6, 8 and 10 fixture traces (`packages/sunrey-chain/src/formal/traces.ts`) through the models;
- runs a deliberately broken variant of each model and expects a counterexample;
- checks that `TESTIMONY_VAULT_ENABLED` and `PUBLICATION_ENABLED` are still `false`.

Kani: `proof_wise_emission_no_overflow_respects_cap` in
`packages/sunrey-chain/rust/crates/native-assets/src/wise.rs` checks, for work ≤ 64, cap ≤ 10⁶ and
φ ≤ 10⁶ ppm, that the emission arithmetic EMIT_EPOCH validation uses does not overflow and respects the cap.

## Commands

```bash
npm run test:formal-smoke     # chain + SkyRey models at smoke bounds, plus Kani-free Rust formal tests
npm run test:formal-extended  # extended bounds
node --test tests/skyrey-formal.test.ts
```

## Limits

- Bounds are small (see each registry entry's `stateBounds`); results hold only within them.
- I3 (no identity–ballot link) is enforced by the Wave 7 linkability tests and the I3 scans, not by a formal model.
- Exchange price formation is outside every model.
