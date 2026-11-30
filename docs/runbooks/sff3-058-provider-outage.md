# SFF3-058 — Provider outage

1. Suspend affected PRISM route only (`PROVIDER_ROUTE_SUSPENSION`).
2. Hold ATLAS reservations for in-flight operations.
3. Query provider status APIs with original idempotency references before any resubmit.
4. Classify unknown outcomes explicitly; escalate per ATLAS settlement runbooks.