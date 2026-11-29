# SFF3-058 — Compromised credentials

1. Revoke affected sessions, API keys, and provider credentials via security plane.
2. Rotate secret references in deployment manifests; never commit raw secrets.
3. Invalidate agent mandates implicated in the incident.
4. Reconcile financial operations initiated during exposure window.