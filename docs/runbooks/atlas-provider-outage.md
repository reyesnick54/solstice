# ATLAS provider outage runbook

**When:** `PROVIDER_TIMEOUT`, `INSTITUTIONAL_OUTAGE`, `NETWORK_PARTITION`, or `UNKNOWN_PROVIDER_RESULT`.

## Steps

1. Apply domain-scoped pause for the affected provider or route if outage is sustained.
2. Keep reservations protected (`uncertainExternal` exposures).
3. When connectivity returns, query each ambiguous operation before any retry.
4. Process duplicate or out-of-order callbacks through the callback replay ledger.
5. Clear pause only after resumption review — incident end does not auto-resume capabilities.

**Degrade to:** Observation-only mode; Kernel must refuse when proofs cannot be satisfied upstream.