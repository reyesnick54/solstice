# Threshold Testimony Vault (Wave 10, switched off)

Firsthand testimony reaches the Civic Integrity Protocol only through registered
human-rights documentation partners. Plaintext never leaves the partner side in
cleartext on the wire to SunRey; public and on-chain artefacts carry **commitment
digests**, partner id, custodian-set id/version, and month bucket only.

## Posture

- Simulation-only partners and custodians in this wave.
- Live capability `skyrey-testimony-vault` stays `LICENSE_REQUIRED` and must not
  activate through any code path here.
- `TESTIMONY_VAULT_PLANE_ENABLED` is compile-time `false`.

## Isolation (P10.1)

- Score-blind and money-blind: no imports from `src/measures`, `src/reward`,
  `src/emission`, `src/api`, Exchange, or SkyRey coin paths.
- Plaintext types live only under `src/testimony/`; other packages must not
  import them.
- `openTestimony` is internal to `src/testimony/aggregation/` (DP aggregation in
  later prompts).

## Erasure

Call sites may overwrite data-key buffers with zeros after use. JavaScript runtimes
cannot guarantee that memory is erased; partners and custodians should treat
host compromise as out of scope for this library.