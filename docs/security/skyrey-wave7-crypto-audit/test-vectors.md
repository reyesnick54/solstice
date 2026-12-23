# Test vectors

## Automated

Run from repository root:

```bash
node --experimental-strip-types --disable-warning=ExperimentalWarning --test \
  packages/civic-integrity/tests/wave7-hybrid-pq.test.ts \
  packages/civic-integrity/tests/wave7-linkability.test.ts
```

## BBS smoke vector

Generated with `@digitalbazaar/bbs-signatures@3.1.0`, cipher suite `BLS12-381-SHA-256`, issuer seed 32× `0x01`:

- Header: `sunrey/civic/bbs_credential/v1` (UTF-8 bytes)
- Messages: two 32-byte slots (see `skyreyBbsMessageFromHexDigest`)

Regenerate: `packages/security/src/skyrey-bbs.ts` helpers in a local Node REPL (tests use live library).

## Linkability game seed

- Primary seed: `skyrey.wave7.linkability.v1`
- Verifiers: 24; epochs: 3
- Bound: advantage ≤ 0.05 over uniform guessing for issuer, operator, chain_observer

## Hybrid settlement vector

- Classical seed: `sha256('wave7-hybrid-pq-test-seed-001')` (hex)
- PQ seed: `sha256('wave7-hybrid-pq-pq-component')` (hex)
- Payload UTF-8: `settled-work-epoch-root:v1:fixture`
- Domain: `sunrey/civic/settlement_signing/v1`