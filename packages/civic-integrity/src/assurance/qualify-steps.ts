/**
 * Canonical step ids for `npm run skyrey:qualify`. Tests compare this list to package.json scripts.
 */
export const SKYREY_QUALIFY_STEP_IDS = [
  'integrity:check',
  'lint:architecture',
  'lint:invariants',
  'check:posture',
  'check:authority-map',
  'check:architecture-freeze',
  'check:api',
  'check:skyrey-threats',
  'check:skyrey-findings',
  'check:activation-test-hooks',
  'test:civic-integrity',
  'test:civic-explorer',
  'test:civic-sdk',
  'test:civic-services-api',
  'test:skyrey-wave4',
  'test:skyrey-wave5',
  'test:skyrey-wave6',
  'test:skyrey-wave7',
  'test:skyrey-wave8',
  'test:skyrey-wave9',
  'test:skyrey-wave10',
  'test:cip-root',
  'test:skyrey-assurance',
  'conformance:civic-api',
  'test:fuzz-smoke',
  'test:formal-smoke',
  'skyrey:perf-smoke',
  'skyrey:dr-drill',
  'test:skyrey-rust-workspace',
  'skyrey:go-no-go',
  'skyrey:counsel-packs',
  'skyrey:audit-package',
  'skyrey:capability-state-proof',
] as const;

export const SKYREY_QUALIFY_EXTENDED_STEP_IDS = [
  'test:fuzz-extended',
  'test:formal-extended',
  'skyrey:perf-full',
] as const;

export type SkyreyQualifyStepId =
  | (typeof SKYREY_QUALIFY_STEP_IDS)[number]
  | (typeof SKYREY_QUALIFY_EXTENDED_STEP_IDS)[number];

export type QualifyStepDef = Readonly<{
  readonly id: SkyreyQualifyStepId;
  readonly npmScript: string | null;
  readonly kind: 'npm' | 'internal';
  readonly argv?: readonly string[];
}>;

export const QUALIFY_STEP_DEFINITIONS: readonly QualifyStepDef[] = Object.freeze([
  { id: 'integrity:check', npmScript: 'integrity:check', kind: 'npm' },
  { id: 'lint:architecture', npmScript: 'lint:architecture', kind: 'npm' },
  { id: 'lint:invariants', npmScript: 'lint:invariants', kind: 'npm' },
  { id: 'check:posture', npmScript: 'check:posture', kind: 'npm' },
  { id: 'check:authority-map', npmScript: 'check:authority-map', kind: 'npm' },
  { id: 'check:architecture-freeze', npmScript: 'check:architecture-freeze', kind: 'npm' },
  { id: 'check:api', npmScript: 'check:api', kind: 'npm' },
  { id: 'check:skyrey-threats', npmScript: 'check:skyrey-threats', kind: 'npm' },
  { id: 'check:skyrey-findings', npmScript: 'check:skyrey-findings', kind: 'npm' },
  { id: 'check:activation-test-hooks', npmScript: 'check:activation-test-hooks', kind: 'npm' },
  { id: 'test:civic-integrity', npmScript: 'test:civic-integrity', kind: 'npm' },
  { id: 'test:civic-explorer', npmScript: 'test:civic-explorer', kind: 'npm' },
  { id: 'test:civic-sdk', npmScript: 'test:civic-sdk', kind: 'npm' },
  { id: 'test:civic-services-api', npmScript: 'test:civic-services-api', kind: 'npm' },
  { id: 'test:skyrey-wave4', npmScript: 'test:skyrey-wave4', kind: 'npm' },
  { id: 'test:skyrey-wave5', npmScript: 'test:skyrey-wave5', kind: 'npm' },
  { id: 'test:skyrey-wave6', npmScript: 'test:skyrey-wave6', kind: 'npm' },
  { id: 'test:skyrey-wave7', npmScript: 'test:skyrey-wave7', kind: 'npm' },
  { id: 'test:skyrey-wave8', npmScript: 'test:skyrey-wave8', kind: 'npm' },
  { id: 'test:skyrey-wave9', npmScript: 'test:skyrey-wave9', kind: 'npm' },
  { id: 'test:skyrey-wave10', npmScript: 'test:skyrey-wave10', kind: 'npm' },
  { id: 'test:cip-root', npmScript: 'test:cip-root', kind: 'npm' },
  { id: 'test:skyrey-assurance', npmScript: 'test:skyrey-assurance', kind: 'npm' },
  { id: 'conformance:civic-api', npmScript: 'conformance:civic-api', kind: 'npm' },
  { id: 'test:fuzz-smoke', npmScript: 'test:fuzz-smoke', kind: 'npm' },
  { id: 'test:formal-smoke', npmScript: 'test:formal-smoke', kind: 'npm' },
  { id: 'skyrey:perf-smoke', npmScript: 'skyrey:perf-smoke', kind: 'npm' },
  { id: 'skyrey:dr-drill', npmScript: 'skyrey:dr-drill', kind: 'npm' },
  { id: 'test:skyrey-rust-workspace', npmScript: 'test:skyrey-rust-workspace', kind: 'npm' },
  { id: 'skyrey:go-no-go', npmScript: 'skyrey:go-no-go', kind: 'npm' },
  { id: 'skyrey:counsel-packs', npmScript: 'skyrey:counsel-packs', kind: 'npm' },
  { id: 'skyrey:audit-package', npmScript: 'skyrey:audit-package', kind: 'npm' },
  { id: 'skyrey:capability-state-proof', npmScript: 'skyrey:capability-state-proof', kind: 'npm' },
  { id: 'test:fuzz-extended', npmScript: 'test:fuzz-extended', kind: 'npm' },
  { id: 'test:formal-extended', npmScript: 'test:formal-extended', kind: 'npm' },
  { id: 'skyrey:perf-full', npmScript: 'skyrey:perf-full', kind: 'npm' },
]);