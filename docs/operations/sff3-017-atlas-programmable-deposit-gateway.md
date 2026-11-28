# SFF3-017 — ATLAS Bank-Issued Programmable Deposit Gateway

Canonical implementation: `packages/sunrey-chain/src/atlas/programmable-deposits`.

SunRey provides infrastructure for **qualified issuing institutions** to represent authorized programmable **institutional deposit claims**. The issuing bank remains the legal and financial authority over its liabilities. SunRey is **not** a licensed deposit-taking institution.

## Distinctions

| Instrument | Role on SunRey |
| --- | --- |
| SunRey Coin / MoonRey Coin | Closed native economic assets (Chunk 71 / SFF3-003) |
| External stablecoins | Settlement instruments; no native mint from deposits |
| Tokenized bank deposits (third-party) | Out of scope unless institution-issued through this gateway |
| **Institutional deposit claim (this gateway)** | Permissioned claim metadata + lifecycle; **not** an exchange listing |
| Conventional customer wallet balance | Kernel-gated accounts service ledger (distinct object) |

Programmable deposit claims use classification `INSTITUTIONAL_DEPOSIT_CLAIM`. They do **not** authorize native crypto issuance or SunRey Exchange listing.

## Scope

- `InstitutionalDepositClaim` schema and lifecycle states
- Qualified issuer checks via ATLAS institution registry (`PROGRAMMABLE_DEPOSIT` capability)
- Liability conservation and duplicate underlying-liability prevention
- Bank-authorized issuance, transfer, and redemption (Execution Authority verified; gateway does not issue authority)
- Conditional payments, beneficiary restrictions, escrow-like reservations (simulation)
- Sandbox permissioned claim commitments and Evidence Vault sealing
- Settlement certificates and institutional reconciliation helpers
- Simulated USD 100,000 liability fixture (`inst:sim-bank-south` / `acct-inst-liability-usd`)

## Non-goals

- No live banking or deposit production (`PROGRAMMABLE_DEPOSIT_LIVE_ENABLED` is `false`)
- No canonical ledger journals from this gateway
- No SunRey Coin or MoonRey Coin supply change
- No public deposit tokens on SunRey Exchange

## Harness

```bash
node --experimental-strip-types --disable-warning=ExperimentalWarning \
  --test packages/sunrey-chain/src/atlas/programmable-deposits/programmable-deposits.test.ts \
        tests/sff3-017-atlas-programmable-deposit.test.ts
```