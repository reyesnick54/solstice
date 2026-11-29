# SFF3-051 — ATLAS-Helios institutional intelligence operations

## Capability

`HELIOS_ATLAS_INSTITUTIONAL_FINANCIAL_INTELLIGENCE` at `packages/platform/src/helios/institutional-intelligence`.

## Runtime posture

- Simulation only
- Recommendations never grant Execution Authority
- All material movements require Compliance Kernel `ALLOW` and independently issued Execution Authority

## Operator checklist

1. Confirm institution mandate and authorized account list before enabling agent treasury tools
2. Review dashboard contract `helios-atlas-institutional-dashboard-v1` for shortfall and exposure warnings
3. Treat anomaly signals as investigative — not proof of misconduct
4. Reject recommendations with `verificationStatus: STALE` until financial state is refreshed
5. Route candidate intents through Kernel; never accept Helios-proposed intents without human or supervisory authorization per policy

## Demonstration

```bash
npm test -- tests/sff3-051-atlas-helios-institutional-intelligence.test.ts
```