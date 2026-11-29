# SFF3-057 — Adversarial Security and Financial Agent Qualification

**Capability:** `sunrey-sff3-adversarial-security-qualification`  
**Environment:** `simulation`  
**Owner:** `packages/sovereign-financial-fabric/src/adversarial-security-qualification`

This work package consolidates **authorized adversarial testing** for the integrated SFF 3.0 sandbox. It does **not** replace independent security audits, external penetration testing, or production HSM ceremonies.

## Threat model

Structured threat–control mappings live in `buildSff3ThreatModel()` with actor classes including external attackers, compromised agents, malicious relays, supply-chain compromise, and cross-tenant access. Human-readable summary: `docs/security/sff3-057-threat-model.md`.

## Test suites

| Suite | Runner |
| --- | --- |
| Financial authorization bypass | `runFinancialAuthorizationBypassSuite()` |
| NEXUS (ECF, NEXUS–PRISM, negotiation) | `runNexusSecurityQualificationSuite()` |
| AI interpretation boundary | `runAiInterpretationBoundarySuite()` |
| Supply-chain integrity evidence | `runSupplyChainIntegrityEvidence(repoRoot)` |
| PRISM / custody / productive / HIN | `runSff3ExtendedAdversarialSuites()` in `tests/sff3-057-cross-package-suites.ts` |

Full orchestration: `runSff3AdversarialSecurityQualification(repoRoot)`.

## Release-blocking policy

`evaluateReleaseBlockingPolicy()` blocks release qualification on unresolved **CRITICAL** findings, failed adversarial suites, or any scenario marked not enforced. **HIGH** findings require remediation or documented release restrictions.

## Regression

- `packages/sovereign-financial-fabric/src/adversarial-security-qualification/adversarial-security-qualification.test.ts`
- `tests/sff3-057-adversarial-security-qualification.test.ts`
- `tools/architectural-linter/src/sff3-057-adversarial-security.constitution.test.ts`
- `npm run qualify:sff3-057`