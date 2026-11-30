# SFF3-059 — Performance Benchmarking and Integrated Security Qualification

**Reference:** SFF3-059  
**Environment:** simulation only  
**Result class:** ENGINEERING_MEASUREMENT (not contractual SLAs)

## Scope

Integrated qualification for the Sovereign Financial Fabric 3.0 families:

- **ATLAS** — institutional sync, policy compile/evaluate, settlement certificates, reconciliation
- **PRISM** — route optimization, executable quotations, ESC capsule binding
- **NEXUS** — relay delivery, PEI throughput, engineering delivery targets
- **Helios** — mandate compile and work-order context assembly (no live model latency without configured endpoint)
- **Financial core** — ledger, exchange, and optional Consumer API baselines
- **Chain** — canonical `sunrey-bench` composition
- **Security** — consolidated crypto, kernel gating, and RC test presence

## Commands

```bash
npm run qualify:sff3
npm run qualify:sff3 -- --profile ci
npm run test:sff3-performance-regression
```

## Artifacts

- JSON report: `performance/sff3/results/sff3-059-*/qualification.json`
- Markdown: same directory `qualification.md`
- Engineering report: `docs/architecture/sff-3.0/SFF3-059_INTEGRATED_PERFORMANCE_SECURITY_QUALIFICATION_REPORT.md`

## Acceptance

`tests/sff3-059-performance-security-qualification.test.ts`

## Constraints

- Kernel gating and ledger invariants must remain enabled under load
- NEXUS concurrent client targets may be reduced on constrained hosts (documented in constraints)
- PostgreSQL qualification remains on `qualify:backend-db`
- Long soak remains on `qualify:performance` with `SUNREY_SOAK_MS`