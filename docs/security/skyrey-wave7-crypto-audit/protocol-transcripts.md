# Protocol transcripts

## 1. Blind BBS credential issuance

1. Client draws 32-byte `secret`; computes `commitmentHex = civicDomainDigest('sunrey/civic/blind_issuance_commitment/v1', secret)`.
2. Client sends **only** `blindDigestHex` to issuer (see `blindIssuanceCommitmentFromSecret`).
3. Issuer builds BBS messages `[commitmentSlot, credentialRecordDigest]` and returns `signature`.
4. Operator stores `credentialDigest` and pseudonyms derived from client registration, **without** identity fields.

## 2. Presentation (epoch registration)

1. Client verifies full credential signature, derives selective-disclosure proof (`skyreyBbsDerivePresentation`).
2. Operator verifies proof (`skyreyBbsVerifyPresentation`) and records `epochPseudonym`, `recordPseudonym`, `credentialDigest`.

## 3. Ballots (Wave 6, unchanged wire)

- Commit carries **digest + nullifier** only (`verification/ballots.ts`).
- `nullifier = claimNullifier(epochPseudonym, claimId, epochId)`.

## 4. Blind voucher issuance

1. Client forms `voucherPayload` digest (`cip.skyrey_voucher.v1`).
2. `skyreyBlindVoucherBegin` → operator `skyreyBlindVoucherSign` → client `skyreyBlindVoucherFinalize`.
3. `voucherSerial = civicRecordDigest('sunrey/civic/voucher_serial/v1', { signatureHex })`.
4. WISE / `EMIT_EPOCH` credits `recipient = voucherSerial` (opaque string).

## 5. Redemption

1. Client presents signature + payload to settlement adapter (off-chain).
2. Chain may show `recipient` address on redemption; **must not** map to identity in protocol stores.

## 6. Revocation

- Operator appends `credentialDigest` to `SkyreyCredentialRevocationList`; no person identifier.