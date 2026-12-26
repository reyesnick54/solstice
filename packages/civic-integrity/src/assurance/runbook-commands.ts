/** Commands referenced by docs/runbooks/SKYREY_CIVIC_DISASTER_RECOVERY.md (existence checked in CI). */

export type SkyreyRunbookCommandRef = Readonly<{
  readonly runbookPath: string;
  readonly npmScript: string;
  readonly description: string;
}>;

export const SKYREY_CIVIC_RUNBOOK_COMMANDS: readonly SkyreyRunbookCommandRef[] = Object.freeze([
  Object.freeze({
    runbookPath: 'docs/runbooks/SKYREY_CIVIC_DISASTER_RECOVERY.md',
    npmScript: 'skyrey:dr-drill',
    description: 'Simulation disaster-recovery drill for the civic record',
  }),
  Object.freeze({
    runbookPath: 'docs/runbooks/SKYREY_CIVIC_DISASTER_RECOVERY.md',
    npmScript: 'skyrey:performance',
    description: 'Post-recovery performance smoke (engineering measurement only)',
  }),
  Object.freeze({
    runbookPath: 'docs/runbooks/SKYREY_CIVIC_DISASTER_RECOVERY.md',
    npmScript: 'demo:civic-evidence',
    description: 'Offline Wave 4 evidence pipeline walkthrough',
  }),
  Object.freeze({
    runbookPath: 'docs/runbooks/SKYREY_CIVIC_DISASTER_RECOVERY.md',
    npmScript: 'qualify:wave9:fast',
    description: 'Platform smoke after civic restore',
  }),
]);