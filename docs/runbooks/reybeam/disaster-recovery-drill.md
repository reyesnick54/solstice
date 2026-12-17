# Runbook — ReyBeam disaster recovery drill

Engineering drill only. Does not activate live capabilities.

## Objective

Restore offline/mailbox/ledger **fixture** state to a consistent point-in-time and
verify:

- ReyBeam Wave 1 durable invariants (`checkReyBeamWave1Invariants`)
- Ledger fixture conservation (`debits === credits` per journal; net zero)

## Run

```bash
npm run reybeam:dr-drill
```

Pass criteria (`result: PASS` in JSON output):

- `durable_invariants_held: true`
- `ledger_debits_equal_credits: true`
- `ledger_conservation_held: true`
- `relational_rows_restored: true`
- `mailbox_restored: true`
- `invented_journals: false`

Automated test: `packages/reybeam/tests/ops-dr-drill.test.ts`.

## Full stack check (release gate)

```bash
npm run integrity:check
npm test
npm run lint:architecture
npm run db:up && npm run db:migrate && npm run test:persistence
npm run typecheck
```

## Notes

- Canonical money mutation remains `Ledger.postJournal` with Execution Authority.
- This drill does not claim managed-cloud PITR; see `docs/runbooks/database-pitr.md`.