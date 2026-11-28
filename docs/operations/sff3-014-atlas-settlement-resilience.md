# SFF3-014 — ATLAS settlement resilience operations

Internal operators use the settlement resilience console at  
`GET /internal/v1/atlas/settlement-resilience/console` (INTERNAL surface, simulation only).

## Daily monitoring

1. Review unresolved exception count and exposure by currency.
2. Confirm reservations remain held for `UNKNOWN_PROVIDER_RESULT`, `PROVIDER_TIMEOUT`, and `PARTIAL_SETTLEMENT`.
3. Verify escalation status for exceptions older than configured thresholds.

## Recovery order

1. **Query provider** using original instruction and idempotency references — never blind retry.
2. **Confirm external result** and seal evidence.
3. If compensation is required, obtain required approvals and verified Execution Authority.
4. Post compensating journals only through authorized ledger paths.
5. Release reservations only after safe resolution states.

## Emergency pause

Domain-scoped pauses (`POST /internal/v1/atlas/settlement-resilience/pause`) do not erase obligations or destroy evidence. Resume with `POST /internal/v1/atlas/settlement-resilience/resume`.

## Runbooks

- [Settlement failure](../runbooks/atlas-settlement-failure.md)
- [Reconciliation incident](../runbooks/atlas-reconciliation-incident.md)
- [Provider outage](../runbooks/atlas-provider-outage.md)
- [Restart recovery](../runbooks/atlas-restart-recovery.md)