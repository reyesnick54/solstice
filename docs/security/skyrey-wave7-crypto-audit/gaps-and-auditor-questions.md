# Known gaps and auditor questions

## Known gaps

1. **Blind BBS on TypeScript** — ADR-0054 primary blind issuance is zkryptium `bbsplus_blind` in Rust.
   This wave uses blind commitments + BBS signatures in TS; Rust path not consensus-active.
2. **OpenDP** — Budget ledger and Laplace helper are simulation placeholders; no `opendp` crate linked.
3. **@cloudflare/blindrsa-ts** — Package declares Node `>=24`; repository CI runs Node 22 (engine warning only).
4. **Wave 6 PoBV release gate** — `skyrey.verification.params.testnet.v1` remains BLOCKED per
   `SKYREY_WAVE6_POBV.md` (β+ / collusion calibration); not part of this PR.

## Questions for reviewers

1. Is the blind commitment + BBS attribute layout sufficient for issuer unlinkability toward ballots?
2. Does RFC 9474 blind RSA provide adequate voucher unlinkability versus blind BBS vouchers in zkryptium?
3. Are residual risks (address reuse, timing, dual issuer) complete for your threat model?
4. Is the hybrid `REQUIRE_ALL` settlement profile appropriately scoped off consensus?
5. What minimum on-chain BBS verification story do you require before testnet credential mode promotion?