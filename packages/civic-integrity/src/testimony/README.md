# Testimony vault (Wave 10, ADR-0058)

Simulation-only while `TESTIMONY_VAULT_ENABLED` is `false`. Partners seal category,
region, month, and an opaque witness token. Custodians hold Shamir shares of data keys.
Aggregation opens ciphertext only inside `aggregation/` and returns count vectors.

Do not import this tree from emission, Exchange, custody settlement, or measure
computation paths.