/**
 * Commands referenced from docs/runbooks/reybeam/*.md — must exist in package.json scripts.
 */

export type ReyBeamRunbookCommand = Readonly<{
  readonly id: string;
  readonly npmScript: string;
  readonly runbookPath: string;
  readonly description: string;
}>;

export const REYBEAM_RUNBOOK_COMMANDS: readonly ReyBeamRunbookCommand[] = Object.freeze([
  {
    id: 'reybeam-dr-drill',
    npmScript: 'reybeam:dr-drill',
    runbookPath: 'docs/runbooks/reybeam/disaster-recovery-drill.md',
    description: 'Run the ReyBeam point-in-time restore drill with invariant checks.',
  },
  {
    id: 'reybeam-ops',
    npmScript: 'reybeam:ops',
    runbookPath: 'docs/runbooks/reybeam/incident-response.md',
    description: 'ReyBeam operator CLI (status, kill-switch catalog, partition assess).',
  },
  {
    id: 'reybeam-tests',
    npmScript: 'test --workspace=@solstice/reybeam',
    runbookPath: 'docs/runbooks/reybeam/incident-response.md',
    description: 'Run ReyBeam domain and ops tests.',
  },
  {
    id: 'db-migrate',
    npmScript: 'db:migrate',
    runbookPath: 'docs/runbooks/reybeam/backup-restore-mailbox-offline-spend.md',
    description: 'Apply PostgreSQL migrations including reybeam schema (V076–V078).',
  },
  {
    id: 'test-persistence-reybeam',
    npmScript: 'test:persistence',
    runbookPath: 'docs/runbooks/reybeam/backup-restore-mailbox-offline-spend.md',
    description: 'Persistence integration tests including tests/persistence/reybeam-*.test.ts.',
  },
  {
    id: 'integrity-check',
    npmScript: 'integrity:check',
    runbookPath: 'docs/runbooks/reybeam/incident-response.md',
    description: 'Repository integrity preflight.',
  },
  {
    id: 'lint-architecture',
    npmScript: 'lint:architecture',
    runbookPath: 'docs/runbooks/reybeam/incident-response.md',
    description: 'Architectural invariants including ReyBeam boundary guards.',
  },
  {
    id: 'sunrey-ops-database-restore-test',
    npmScript: 'sunrey-ops',
    runbookPath: 'docs/runbooks/reybeam/backup-restore-mailbox-offline-spend.md',
    description: 'Application database restore-test subcommand (simulation).',
  },
]);

export function reybeamRunbookCatalog(): readonly ReyBeamRunbookCommand[] {
  return REYBEAM_RUNBOOK_COMMANDS;
}