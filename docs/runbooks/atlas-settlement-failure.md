# ATLAS settlement failure runbook

**When:** Settlement exception with classification `REJECTED_TRANSACTION`, `PARTIAL_SETTLEMENT`, or `DUPLICATE_INSTRUCTION`.

## Steps

1. Open the exception in the internal console (`GET /internal/v1/atlas/settlement-exceptions/:exceptionId`).
2. Confirm last confirmed state and affected legs — do not assume full settlement.
3. For partial legs, mark compensation required; do not release reservations until exposure is reconciled.
4. Seal recovery transitions in the Evidence Vault before closing the incident.
5. Record resolution in recovery history; state must reach `RESOLVED` only after human approval when required.

**Never:** Post a second external payment without provider query when state is `SUBMISSION_UNKNOWN`.