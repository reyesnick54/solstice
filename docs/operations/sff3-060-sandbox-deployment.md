# SFF3-060 — SFF 3.0 sandbox deployment manifest (simulation)

**Reference:** SFF3-060  
**Capability:** `sunrey-sff3-final-release-candidate`  
**Posture:** simulation only — no `LIVE_*` activation

## Scope

Reproducible local and container qualification for ATLAS, PRISM, NEXUS, Helios, Exchange, custody, Kernel, ledger, and Platform API components integrated through canonical owners.

## Preconditions

```bash
npm install
npm run db:up
npm run db:migrate
```

## Core services

| Component | Role | Readiness |
|-----------|------|-----------|
| PostgreSQL | Operational persistence | `npm run test:persistence` |
| Platform API | `/api/v1` + SFF3 RC routes | `GET /health`, `GET /ready` |
| SunRey Chain sim | Trust layer simulation | `npm run test:blockchain` |
| NEXUS relay fabric | Encrypted messaging simulation | `tests/sff3-035-nexus-relay-fabric.test.ts` |

## SFF3 qualification endpoints

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/v1/sff3/release-candidate/readiness` | Final RC readiness report |
| GET | `/api/v1/sff3/release-candidate/truth-audit` | SFF3-001..050 inventory |
| POST | `/api/v1/sff3/release-candidate/qualification/executive-demos` | Five executive scenarios |

## Remote sandbox blocker

Authorized Hetzner sandbox credentials are not available in autonomous CI agents. This document and `SFF3_SANDBOX_DEPLOYMENT_MANIFEST` qualify **reproducible artifacts** only until operator-driven sandbox deployment supplies runtime evidence.

## Rollback

- Roll back application containers and configuration.
- **Do not** reverse database migrations that committed ledger journals.
- Financial corrections use compensating ledger entries through Kernel-gated posting only.

## Demonstration scripts

```bash
node --experimental-strip-types scripts/demo-sff3-060-executive-scenarios.mjs
node --experimental-strip-types scripts/generate-sff3-060-qualification-artifacts.mjs
```