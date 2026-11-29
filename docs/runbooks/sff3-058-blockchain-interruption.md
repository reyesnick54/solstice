# SFF3-058 — Blockchain interruption

1. Assess validator quorum and domain placement (3+2+2 dev profile).
2. Apply signer fencing before restarting validators; refuse stale high-watermark rollback.
3. Run `scripts/chaos/blockchain-recovery.mjs` in sandbox.
4. Do not reinterpret financial journals from chain tips without ledger reconciliation.