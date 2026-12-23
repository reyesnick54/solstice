# Linkability game results (P7.10)

Executed by `packages/civic-integrity/tests/wave7-linkability.test.ts`.

## Primary adversaries

| Adversary | Challenge | Expected correct guesses | Advantage bound |
| --- | --- | --- | --- |
| Issuer | nullifier / voucher serial | 0 | ≤ 0.05 |
| SunRey operator | nullifier / voucher serial | 0 | ≤ 0.05 |
| Chain observer | nullifier / voucher serial | 0 | ≤ 0.05 |

Adversary views are implemented in `linkability-game.ts` (`adversaryView`); guesses that would require
joining identity fields to operator rows return `-1` (no answer).

## Residual risk scenarios (documented, not hidden)

| Scenario | Config | Expected |
| --- | --- | --- |
| Address reuse | `addressReuseFractionPerMille: 1000` | `issuer_plus_chain` advantage > 0.1 |
| Immediate redemption timing | `immediateRedemptionFractionPerMille: 500` | operator advantage still ≤ bound without identity metadata |

## Confidence

Simulation uses 95% confidence metadata on results (`confidence: 0.95`); tests are deterministic
for CI reproducibility.