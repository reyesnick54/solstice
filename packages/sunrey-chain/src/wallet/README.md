# SunRey wallet (testnet blind vouchers)

## Redeeming blind SkyRey vouchers

Blind vouchers credit SkyRey on redeem via `NATIVE_ASSET_REDEEM_VOUCHER` (testnet only). Wallets should treat redemption as a separate step from holding the voucher object offline.

### Timing

- Wait until the matching epoch's `EMIT_EPOCH` v3 transaction has committed and the per-epoch voucher reward pool is funded.
- Redeem only after the settlement anchor for that epoch is final on chain (same epoch ordering as legacy WISE emission).
- Do not broadcast redeem transactions before the emission delay for the anchored settlement has elapsed.

### Recipient addresses and privacy

- Use a **fresh recipient account id** per voucher redemption, and redeem at a random later time. Reusing a
  recipient or redeeming right after issuance links redemptions in the public ledger even though vouchers are blind.
- A voucher is an RFC 9474 blind RSA signature (RSABSSA-SHA384-PSS-Randomized) over a prepared message that holds
  the epoch, the denomination and a random serial. It does **not** include the recipient; the recipient is chosen in
  the redeem payload (`NATIVE_ASSET_REDEEM_VOUCHER` V2, `src/native-assets/redeem-voucher.ts`).
- The redeem payload also carries the epoch voucher key (SPKI DER) and the settlement authority's certificate over
  it (`voucherKeyCertificateMessage`). Consensus verifies the certificate against the registered authority and the
  voucher signature against the key.
- Denominations are powers of two. On-chain vouchers use the chain epoch number (decimal) as their epoch id.

### Double spend

- Each voucher serial redeems once. After a successful redeem, keep the spend evidence locally; a second redeem of
  the same voucher, to any recipient, is rejected.
