# SkyRey / CIP formal models (Wave 11 — P11.3)

Bounded formal assurance for Civic Integrity Protocol invariants **I1–I7**.
Properties are **model checked within stated bounds**. This is **not**
whole-system formal verification.

## Commands

```
npm run skyrey-civic-formal -- smoke
npm run test:skyrey-formal-smoke
npm run skyrey-civic-formal -- fuzz-smoke
```

Extended (local / nightly formal-extended workflow):

```
npm run skyrey-civic-formal -- extended
npm run skyrey-civic-formal -- fuzz-extended
```

Root acceptance:

```
node --experimental-strip-types --disable-warning=ExperimentalWarning --test tests/skyrey-formal.test.ts
```

## Layout

| Path | Role |
| --- | --- |
| `packages/civic-integrity/src/assurance/` | Executable twins, property sequences, civic fuzz smoke |
| `packages/civic-integrity/formal/registry/` | Invariant + model registries |
| `packages/civic-integrity/formal/tla/` | TLA+ reference modules (human-readable; CI uses TS twins) |
| `tests/skyrey-formal.test.ts` | P11.3 acceptance |

## Claim language

Use only:

> model checked within stated bounds

Do not claim proven, verified, certified, or compliant in engineering reports.