# SFF3-040 — NEXUS Proof of Economic Intent Cryptographic Protocol

**Reference:** `SFF3-040`  
**Owner:** `packages/sovereign-financial-fabric/src/nexus/proof-of-economic-intent`  
**Environment:** simulation only

## Purpose

Proof of Economic Intent (PEI) cryptographically binds an economic instruction to:

- The originating NEXUS economic message
- Verified economic identity and controlling principal
- Exact canonical financial terms and applicable mandate/policy
- Permitted audience, expiry, and replay controls

PEI establishes **integrity and provenance**. It is **not** Execution Authority, legal enforceability, spendability, or permission to post journals.

## Commitment construction

```
IntentCommitment = Hash_domain(
  CanonicalEncode(
    protocol_version,
    domain_identifier,
    economic_message_reference,
    identity_reference,
    controlling_principal,
    mandate_reference,
    policy_commitment,
    economic_terms_commitment,
    permitted_audience,
    intended_counterparty,
    nonce,
    not_before,
    expiry
  )
)

ProofOfEconomicIntent = Sign(IntentCommitment_material)
```

Hashing uses `@solstice/sff-shared-foundations` canonical bytes and the `SFF_PROOF_OF_ECONOMIC_INTENT_V1` domain. Sensitive commercial payloads use salted hiding commitments — not predictable plaintext hashes.

## Verification vs execution eligibility

| Check | Historical verification | New execution |
| --- | --- | --- |
| Signature valid | yes | required |
| Terms commitment intact | yes | required |
| Mandate active | n/a | required |
| Not expired / not revoked | n/a | required |
| Single-use not consumed | n/a | required |
| Kernel ALLOW + EA | n/a | required (canonical spine) |

## Integration spine

1. NEXUS economic message (invoice)
2. PEI construction and verification
3. Candidate `ActionIntent` translation
4. Compliance Kernel decision
5. ATLAS spendability (simulation port)
6. PRISM Economic Settlement Capsule binding
7. Simulated execution and ATLAS Settlement Certificate
8. Encrypted settlement receipt message

NEXUS never executes financial mutations.

## Threat model

See `PEI_THREAT_CONTROLS` in the owner package for signature forgery, mandate substitution, cross-domain replay, agent self-authorization, duplicate consumption, and unauthorized disclosure controls.

## Tests

- `packages/sovereign-financial-fabric/src/nexus/proof-of-economic-intent/pei.test.ts`
- `tests/sff3-040-nexus-pei.test.ts`
- `tools/architectural-linter/src/sff3-040-nexus-pei.constitution.test.ts`