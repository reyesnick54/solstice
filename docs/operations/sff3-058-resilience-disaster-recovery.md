# SFF3-058 — Resilience and disaster recovery operations

Chaos injection and recovery exercises run only in **simulation** and authorized non-production tiers (`LOCAL`, `TEST`, `SANDBOX`, `STAGING`, `PREPRODUCTION`).

## Qualification

```bash
npm run chaos:sff3-058
node --test tests/sff3-058-resilience-disaster-recovery.test.ts
```

## Service criticality

See `packages/sovereign-financial-fabric/src/resilience/service-criticality-registry.ts` for per-service RTO/RPO targets and degraded behavior.

## Degraded modes

Scoped modes (`FINANCIAL_READ_ONLY`, `PROVIDER_ROUTE_SUSPENSION`, `AGENT_RECOMMENDATION_ONLY`, etc.) must not disable unrelated capabilities. Definitions live in `degraded-modes.ts`.

## Runbooks

| Scenario | Runbook |
| --- | --- |
| Complete application host loss | [sff3-058-complete-host-loss.md](../runbooks/sff3-058-complete-host-loss.md) |
| Database loss | [sff3-058-database-loss.md](../runbooks/sff3-058-database-loss.md) |
| Storage failure | [sff3-058-storage-failure.md](../runbooks/sff3-058-storage-failure.md) |
| Provider outage | [sff3-058-provider-outage.md](../runbooks/sff3-058-provider-outage.md) |
| Blockchain interruption | [sff3-058-blockchain-interruption.md](../runbooks/sff3-058-blockchain-interruption.md) |
| Relay outage | [sff3-058-relay-outage.md](../runbooks/sff3-058-relay-outage.md) |
| Compromised credentials | [sff3-058-compromised-credentials.md](../runbooks/sff3-058-compromised-credentials.md) |
| Regional disruption | [sff3-058-regional-disruption.md](../runbooks/sff3-058-regional-disruption.md) |

## Recovery order (financial workflows)

1. Load durable operation state.
2. Verify authority and mandates.
3. Query providers for unknown external outcomes — never blind retry.
4. Hold reservations until reconciliation completes.
5. Seal evidence for every recovery transition.

Report: [SFF3-058 qualification report](../architecture/sff-3.0/SFF3-058_RESILIENCE_DISASTER_RECOVERY_REPORT.md).