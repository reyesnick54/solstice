# SkyRey threat coverage inventory

Statuses are **engineering coverage**, not verification certificates.

The machine-readable register is `packages/civic-integrity/src/assurance/threat-registry.ts` (`buildSkyReyThreatCoverageRegistry`).

| Area | Gate | Status |
| --- | --- | --- |
| CIP invariants I1–I7 | `tests/skyrey-threat-coverage.test.ts` | IMPLEMENTED |
| Wave 4–9 threats | Registry rows `SKY-W4-*` … `SKY-W9-*` | IMPLEMENTED |
| Chain / Exchange SkyRey | `SKY-CH-EMIT-BYPASS` | IMPLEMENTED |
| Testimony compulsion T1–T10 | `wave10-threat-t*.test.ts` | IMPLEMENTED |
| Testimony ops / live enable | `TV-OPS-LIVE-ENABLE` | IMPLEMENTED |
| System threat model doc | `docs/architecture/threat-models/SKYREY_CIP_SYSTEM_THREAT_MODEL.md` | IMPLEMENTED |
| Fuzzing (Wave 11 P11.2) | `docs/assurance/fuzz-targets.md` | PARTIAL until P11.2 lands |

Command:

```
node --experimental-strip-types --test tests/skyrey-threat-coverage.test.ts
```

Independent threat-model workshop validation remains an external gate.