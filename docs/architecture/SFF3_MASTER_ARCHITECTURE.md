# Sovereign Financial Fabric 3.0 — master architecture

**Chunk:** SFF3-002  
**Status:** ACCEPTED_FOR_ENGINEERING (simulation)  
**Depends on:** SFF3-001 repository audit, ADR-0036 through ADR-0046  
**Package:** `packages/sovereign-financial-fabric`

## Purpose

SFF3 modernizes SunRey institutional finance, external settlement, and
decentralized economic communications without forking monetary authority.
This specification is **integration architecture only** on the current
`main` tree. Production and mainnet remain disabled.

## Technology families

| Family | Responsibility | Canonical wiring owners | Must never |
| --- | --- | --- | --- |
| **ATLAS** | Verified institutional financial state, programmable deposits, settlement coordination, reconciliation | `packages/payments`, `packages/treasury`, `packages/persistence`, `services/accounts`, `packages/ledger` (via authorized ports) | Post journals, own ledger, override Kernel |
| **PRISM** | External interoperability, stablecoin-enabled payment rails, fiat ↔ native conversion orchestration | `packages/payments`, `packages/custody`, `packages/sunrey-exchange`, provider runtimes under `packages/sunrey-chain` | Bypass custody authority, mint, activate LIVE rails |
| **NEXUS** | Encrypted economic communications, authenticated intent, autonomous negotiation | `packages/identity`, `packages/permissions`, `packages/information-market`, `packages/sunrey-agent` | Issue Execution Authority, post journals, bypass Kernel |

**Helios** (`packages/platform/src/helios`) supplies intelligence and
optimization to ATLAS and PRISM adapters. It does not authorize mutations.

## Core doctrine

```
NEXUS → economic intent (not execution)
Helios → intelligence (not authority)
Kernel → eligibility
Execution Authority → authorized mutations
ATLAS → institutional state coordination
PRISM → settlement orchestration
Universal Ledger → SunRey fiat accounting
SunRey Blockchain → native monetary state
External banks → their own liabilities
```

Machine-readable doctrine: `@solstice/sovereign-financial-fabric/doctrine`.

## Authority and dependency direction

```mermaid
flowchart TB
  subgraph intent [Intent plane]
    NEXUS[NEXUS]
    Agent[sunrey-agent]
  end
  subgraph intel [Intelligence plane]
    Helios[Helios]
  end
  subgraph govern [Governance plane]
    Kernel[Compliance Kernel]
    EA[Execution Authority]
  end
  subgraph state [Authoritative state]
    Ledger[Universal Ledger]
    Chain[SunRey Blockchain]
    Bank[External bank liabilities]
  end
  subgraph coord [SFF3 coordination]
    ATLAS[ATLAS]
    PRISM[PRISM]
  end
  NEXUS --> Kernel
  Agent --> Kernel
  Helios -.-> ATLAS
  Helios -.-> PRISM
  Kernel --> EA
  EA --> Ledger
  ATLAS --> Ledger
  PRISM --> Ledger
  PRISM --> Chain
  ATLAS -.-> Bank
  PRISM -.-> Bank
```

Permitted **package** imports for `packages/sovereign-financial-fabric`
are listed in `manifest.json`. Orchestration services wire concrete
adapters; the fabric package exports **ports and vocabulary only**.

## Public surfaces

| Export | Content |
| --- | --- |
| `@solstice/sovereign-financial-fabric` | Master capability and family re-exports |
| `@solstice/sovereign-financial-fabric/atlas` | ATLAS ports and capability gate |
| `@solstice/sovereign-financial-fabric/prism` | PRISM ports and capability gate |
| `@solstice/sovereign-financial-fabric/nexus` | NEXUS ports and capability gate |
| `@solstice/sovereign-financial-fabric/correlation` | Economic transaction correlation model |
| `@solstice/sovereign-financial-fabric/lifecycle` | Lifecycle stages → canonical events |
| `@solstice/sovereign-financial-fabric/gates` | Simulation-first activation gates |

## Correlation and lifecycle

Every cross-family flow carries an `Sff3CorrelationId` linking intent,
Kernel submission, authority reference, ledger journal, settlement
instruction, external confirmation, and evidence vault entries.

Lifecycle stages and their canonical event aliases are defined in
`packages/sovereign-financial-fabric/src/lifecycle`. Prefer emitting the
canonical `packages/events` types; use SFF3 stage labels in correlation
segments and observability.

## Capability gates

Per-family gates: `SIMULATION` → `SANDBOX_INTEGRATION` →
`PROVIDER_CERTIFIED` → `PRODUCTION_AUTHORIZED` → `PRODUCTION_ACTIVE`.

All families default to **SIMULATION only**. `sff3ProductionActive()` is
hard-coded false.

## Security

No AI model, messaging adapter, provider integration, optimizer, or
institution API may bypass the Compliance Kernel, Universal Ledger
posting API, or Execution Authority. External evidence may inform
Kernel proofs; it may never independently authorize mutation.

## Migration strategy

See [`sff3/MIGRATION_STRATEGY.md`](./sff3/MIGRATION_STRATEGY.md).

## Related decisions

- [ADR-0036](./adr/ADR-0036-sff3-foundation.md) — foundation
- [ADR-0037](./adr/ADR-0037-sff3-canonical-authority-ownership.md) through [ADR-0046](./adr/ADR-0046-sff3-jurisdictional-activation.md)