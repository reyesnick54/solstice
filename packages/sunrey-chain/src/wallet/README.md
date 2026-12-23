# SunRey wallet (testnet blind vouchers)

## Redeeming blind SkyRey vouchers

Blind vouchers credit SkyRey on redeem via `NATIVE_ASSET_REDEEM_VOUCHER` (testnet only). Wallets should treat redemption as a separate step from holding the voucher object offline.

### Timing

- Wait until the matching epoch's `EMIT_EPOCH` v3 transaction has committed and the per-epoch voucher reward pool is funded.
- Redeem only after the settlement anchor for that epoch is final on chain (same epoch ordering as legacy WISE emission).
- Do not broadcast redeem transactions before the emission delay for the anchored settlement has elapsed.

### Recipient addresses and privacy

- Use a **fresh recipient account id** per voucher redemption when possible. Reusing the same on-chain recipient links multiple redemptions in the public ledger even though vouchers are blind off chain.
- The voucher signature binds denomination, settlement digest, and serial digest; it does **not** include the recipient. The recipient is chosen at redeem time in the transaction payload.
- Hold vouchers locally; never paste settlement signer material into the wallet. Only the chain-verified settlement authority signature on the voucher is carried on the redeem wire.

### Double spend

- Each `serialDigest` may redeem once on chain. After a successful redeem, retain the spend evidence locally; a second redeem with the same serial is rejected.