# SFF3-015 — ATLAS Institutional AI Agent Financial Firewall

**Owner:** `packages/sunrey-agent/src/institutional-firewall`  
**Capability:** `sunrey-atlas-agent-financial-firewall`

Deterministic institutional boundary for AI-agent-initiated financial actions in simulation. Agents may receive narrowly scoped, audience-bound capability credentials and transaction-bound authorization terms. Neither credential is Execution Authority, and neither grants ledger posting or custody signing.

## Integration

- **ProposalGate / Chunk 98:** agents still propose; the gateway returns `ALLOW_PROPOSAL` or `REFUSE` only.
- **Compliance Kernel / Execution Authority:** unchanged; Kernel issues EA only after human or institutional workflow outside this module.
- **ATLAS EGSE:** optional `SpendabilityAssessmentPort` consults Evidence-Gated Spendability before allowance.
- **Helios:** optional read-only `HeliosInsightPort`; `grantsExecutionAuthority` is always `false`.
- **Evidence Vault:** every evaluation seals `ATLAS_AGENT_FIREWALL_DECISION`.

## Security properties

- Communication credentials (capability HMAC) are separate from institution transaction-binding secrets.
- Models cannot obtain financial signing keys (`financialSigningKeyId` and `custodyKeyId` remain `null` on identity).
- Principal-level aggregate limits use atomic reservations across concurrent agents.
- Institution emergency isolation blocks all agent execution until cleared.
- Agent Passport discloses only qualification, permitted capabilities, and expiry — never secrets.

## Operations

Revoke agents or mandates through `AgentFirewallRevocationRegistry`. Re-run `reevaluateRevocationBeforeExecution` immediately before irreversible handoff to custody or payments orchestration.

Production activation, `LIVE_*` flags, and live bank connectivity remain disabled.