# SFF3-057 Threat Model (Summary)

**Reference:** SFF3-057  
**Machine-readable mappings:** `buildSff3ThreatModel()` in the qualification package.

## Threat actors

External malicious actors; compromised customer devices; compromised institutional credentials; compromised AI agents; malicious economic counterparties; malicious relay operators; compromised machine identities; untrusted financial providers; malicious insiders; software supply-chain compromise; network disruption; cross-tenant access.

## Trust boundaries

1. **Financial execution** — Public API → Compliance Kernel → Execution Authority → Ledger (no bypass paths).
2. **Agents** — Interpretation and proposals only; ProposalGate before Kernel; agents never hold Execution Authority issuers.
3. **NEXUS** — Relay-opaque ciphertext → Economic Communication Firewall → payment gateway (no message-alone authorization).
4. **PRISM** — Sovereign asset firewall before external funding, listing, or settlement admission.
5. **ATLAS** — Institutional agent firewall and reconciliation evidence (simulation ports).
6. **HIN** — Purpose-bound consent, clean-room computation, tenant/requester binding.

## Controls (representative)

| Layer | Preventive | Detective | Recovery |
| --- | --- | --- | --- |
| Kernel / EA | Six proofs, HMAC scope | Evidence Vault | Compensating entries |
| Agent | Mandate budgets, structural import bans | Security incident runbooks | Revocation |
| NEXUS | E2E encryption, ECF | Replay nonces, abuse reports | Credential rotation |
| CI / supply chain | Lockfiles, secret scan, merge integrity | SBOM, architectural linter | Rollback |

Independent penetration testing remains required for production qualification.