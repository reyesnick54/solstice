# SkyRey Civic Integrity Protocol — threat model (L0–L8)

**Status:** Engineering assurance (Wave 11, P11.1).  
**Register:** machine-readable coverage in `skyrey-threat-register.json` (schema `sunrey.skyrey.threat_register.v1`), enforced by `npm run check:skyrey-threats`.  
**Related:** [ADR-0053](../adr/ADR-0053-civic-integrity-protocol.md) (invariants I1–I7), [SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md](./SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md) (adversaries **T1**–**T10**), [reybeam.md](../../threat-models/reybeam.md).

## Layer reference architecture

| Layer | Plane | Scope |
| --- | --- | --- |
| **L0** | Inputs | Source admission, snapshots, testimony intake |
| **L1** | Civic Evidence Graph | Bitemporal graph, observers, rebuild |
| **L2** | Claim Engine | AI proposals; source text is untrusted |
| **L3** | Verification | Assignment, ballots, gate, right of reply |
| **L4** | Measures & lenses | Score-blind measures (`PUBLICATION_ENABLED = false`) |
| **L5** | Chain & economy | EvidenceAnchor, WISE emission, settlement, vouchers |
| **L6** | Products | Integrity / Verification APIs, streams, explorer, verifiers, Exchange |
| **L7** | Privacy | Participation tokens, blind vouchers, DP, sealed state |
| **L8** | Testimony vault | Threshold testimony (switched off; see ADR-0058) |

Each layer below lists STRIDE-class risks with stable ids. Controls and automated tests are pointers into the register (not duplicated here).

## L0 — inputs

| threatId | STRIDE | Adversary (summary) |
| --- | --- | --- |
| SKY-L0-001 | Tampering | Source poisoning / forged observer attestations |
| SKY-L0-002 | Information disclosure | Private-person data smuggled in snapshots |
| SKY-L0-003 | Spoofing | Single-cell source admission |
| SKY-L0-004 | Spoofing | Unregistered testimony partner |

## L1 — Civic Evidence Graph

| threatId | STRIDE | Adversary (summary) |
| --- | --- | --- |
| SKY-L1-001 | Tampering | Graph rewrite from forged vault anchors |
| SKY-L1-002 | Tampering | Backdated or non-deterministic evidence batches |
| SKY-L1-003 | Information disclosure | Natural-person subject linkage in events |
| SKY-L1-004 | Elevation | Observer registry capture |

## L2 — Claim Engine

| threatId | STRIDE | Adversary (summary) |
| --- | --- | --- |
| SKY-L2-001 | Tampering | Prompt injection through source text |
| SKY-L2-002 | Tampering | AI mutates claim status without gate |
| SKY-L2-003 | Spoofing | Model hallucination presented as fact |
| SKY-L2-004 | Elevation | Forged `GateDecision` outside `src/gate` |

## L3 — verification

| threatId | STRIDE | Adversary (summary) |
| --- | --- | --- |
| SKY-L3-001 | Spoofing | Sybil verifiers |
| SKY-L3-002 | Tampering | ≤30% coordinated stake brigading |
| SKY-L3-003 | Tampering | Collusion rings |
| SKY-L3-004 | Tampering | Brigade corroboration gaming |
| SKY-L3-005 | Information disclosure | Right-of-reply suppression (I7) |

## L4 — measures and lenses

| threatId | STRIDE | Adversary (summary) |
| --- | --- | --- |
| SKY-L4-001 | Information disclosure | Ranking via measure API queries (I4) |
| SKY-L4-002 | Information disclosure | Cross-subject lens ordering (I4) |
| SKY-L4-003 | Information disclosure | Measure-to-money leakage (I1) |
| SKY-L4-004 | Elevation | Measure publication while disabled |

## L5 — chain anchoring and SkyRey economy

| threatId | STRIDE | Adversary (summary) |
| --- | --- | --- |
| SKY-L5-001 | Tampering | Emission gaming via unsettled claims (I1) |
| SKY-L5-002 | Tampering | Dishonest ballot reporting |
| SKY-L5-003 | Tampering | Evidence / claim-engine anchor withholding |
| SKY-L5-004 | Denial of service | Chain reorganisation before assignment beacon finality |

## L6 — products

| threatId | STRIDE | Adversary (summary) |
| --- | --- | --- |
| SKY-L6-001 | Information disclosure | Unauthenticated civic export |
| SKY-L6-002 | Denial of service | Public API flooding (`ACCEPTED_RISK` — edge controls) |
| SKY-L6-003 | Tampering | Tampered civic export bundles |
| SKY-L6-004 | Information disclosure | Composite ranking in API bootstrap (I4) |
| SKY-L6-005 | Elevation | Malicious platform operator |

## L7 — privacy plane

| threatId | STRIDE | Adversary (summary) |
| --- | --- | --- |
| SKY-L7-001 | Information disclosure | Verifier de-anonymisation via tokens (I3) |
| SKY-L7-002 | Information disclosure | Voucher linkability (I3) |
| SKY-L7-003 | Information disclosure | DP budget exhaustion probing (I3) |
| SKY-L7-004 | Information disclosure | Harvest-now-decrypt-later on sealed state (I3) |

## L8 — Threshold Testimony Vault

Layer **L8** adversaries **T1**–**T10** are documented in [SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md](./SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md). Each maps to `packages/civic-integrity/tests/wave10-threat-t{n}-*.test.ts` and rows in the register.

## Cross-cutting adversaries

- **Malicious operator / insider:** SKY-L6-005; testimony-specific variants T3, T1.  
- **Key compromise:** L5/L7/L8 cryptographic controls (hybrid KEM, Shamir, AEAD).  
- **Regulatory:** all rows carry `legalReviewState: RESEARCH_REQUIRED` until counsel sign-off is recorded outside the repo.

## Assurance limits (Wave 11)

Formal results are *model checked within stated bounds*; fuzzing is *no failure found in N cases with seed S*; this threat register proves **control and test presence only**, not production safety or compliance.