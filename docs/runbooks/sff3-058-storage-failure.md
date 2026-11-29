# SFF3-058 — Storage failure

1. Identify affected class: PostgreSQL volume, evidence store, or NEXUS encrypted object storage.
2. For NEXUS: restore ciphertext only; do not import plaintext message archives.
3. Rebuild Explorer/indexer state from chain when applicable (Chunk 55).
4. Verify hash-chained evidence integrity before closing incident.