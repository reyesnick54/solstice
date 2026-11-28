# SFF3 migration strategy

Simulation-first sequencing. No step flips `ENVIRONMENT` or any `LIVE_*` flag.

## Phase 0 — Architecture (this PR)

- Register `packages/sovereign-financial-fabric` and ADR-0036–0045.
- Export typed ports; wire nothing executable in the fabric package.
- Extend linters and chunk declaration `SFF3-002`.

## Phase 1 — Read-path integration

- ATLAS: reconcile external provider snapshots against ledger projections
  in `services/accounts` and `packages/persistence` using correlation IDs.
- PRISM: route settlement quotes through existing `packages/payments` and
  `packages/custody` simulation adapters.
- NEXUS: route encrypted payloads through `packages/information-market`
  consent boundaries into `ActionIntent` materialization at ProposalGate.

## Phase 2 — Sandbox integration gate

- Enable `SANDBOX_INTEGRATION` per-family only when provider-candidate
  fixtures pass certification harnesses already owned by `packages/sunrey-chain`.
- Continue fail-closed Kernel gating for all mutators.

## Phase 3 — Provider-certified gate

- Bind ATLAS and PRISM to Chunk 152 / 151 provider-candidate profiles.
- No live credentials; descriptor refs only via `packages/security`.

## Phase 4 — Production-authorized / active

- Requires human ceremony, operating scope, and production economic
  authorization chunks already marked **not active** on `main`.
- SFF3 gates remain false until external approval axes in ADR registry allow.

## Compatibility

Existing package public APIs remain unchanged. Callers opt into SFF3 ports
at orchestration layers (`services/api`, future dedicated coordinators).
Regression suites must continue to pass at each phase boundary.