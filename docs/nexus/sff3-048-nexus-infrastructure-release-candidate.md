# SFF3-048 — NEXUS Economic Communication Network Release Candidate

**Reference:** SFF3-048  
**Capability:** `sunrey-nexus-infrastructure-release-candidate`  
**Owner:** `packages/sovereign-financial-fabric/src/nexus/infrastructure-release-candidate`

## Purpose

Consolidates NEXUS foundation chunks (SFF3-034 through SFF3-040) into an externally integratable protocol release candidate with Developer SDK surfaces, relay operator tooling, network governance, measured benchmarks, and an integrated sandbox demonstration.

## Truth audit

`buildNexusWorkPackageTruthAudit` verifies:

- Implementation owners for SFF3-034..040
- Test coverage under `tests/sff3-034` .. `tests/sff3-040`
- Cross-cutting platform gaps SFF3-WP-041..047 (explicitly not declared as NEXUS chunk owners)

## Developer SDK

Import consolidated surfaces:

```ts
import { NexusDeveloperClient } from '@solstice/sunrey-sdk/nexus-developer';
```

Examples:

- `packages/sunrey-sdk/examples/nexus-encrypted-chat.ts`
- `packages/sunrey-sdk/examples/nexus-economic-invoice-flow.ts`

Financial SDK operations produce **candidate** ActionIntents and PEI artifacts; they do not call ledger mutators.

## Relay Operator Toolkit

`validateRelayOperatorConfiguration` and `DEFAULT_RELAY_OPERATOR_TOOLKIT_PLAN` document installation, quotas, health monitoring, backup, credential rotation, and controlled operator removal. See [relay operator guide](../developers/nexus-relay-operator-guide.md).

## Network governance

`NexusNetworkGovernanceRegistry` records qualified operators, service levels, data handling obligations, suspension, and revocation rules without collecting unnecessary customer communication metadata.

## Protocol upgrades

`negotiateNexusProtocolVersion` enforces `STRICT_NO_DOWNGRADE`. Deprecated preview versions are refused with migration hints.

## Supply-chain

`buildNexusReleaseCandidateSbom` emits a minimal SBOM over canonical NEXUS package dependencies. Upgrade procedure: review npm audit, bump pinned workspace packages, re-run `npm run ci`.

## Operator revocation

Revocation sets operator status `REVOKED` in the governance registry and relies on relay admission `RELAY_REVOKED` enforcement. It does not delete historical ciphertext envelopes (retention policies apply).

## Qualification

- Acceptance: `tests/sff3-048-nexus-infrastructure-release-candidate.test.ts`
- Readiness: `buildNexusInfrastructureReleaseCandidateReadinessReport`
- E2E: `runNexusInfrastructureSandboxE2e` (15 steps)

## Posture

- `ENVIRONMENT=simulation`
- No relay cryptocurrency
- No plaintext on relay
- Production financial execution disabled