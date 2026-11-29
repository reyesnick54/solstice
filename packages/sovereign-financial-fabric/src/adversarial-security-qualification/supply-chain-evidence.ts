import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { QualificationSuiteReport, SuiteScenarioResult } from './types.ts';

export function runSupplyChainIntegrityEvidence(repoRoot: string): QualificationSuiteReport {
  const scenarios: SuiteScenarioResult[] = [];

  const lockPath = join(repoRoot, 'package-lock.json');
  scenarios.push(
    Object.freeze({
      scenarioId: 'npm-lockfile-present',
      enforced: existsSync(lockPath),
      code: existsSync(lockPath) ? null : 'MISSING_LOCKFILE',
      detail: 'package-lock.json supports dependency provenance',
    }),
  );

  const mergeIntegrity = join(repoRoot, 'scripts/check-merge-integrity.mjs');
  scenarios.push(
    Object.freeze({
      scenarioId: 'merge-integrity-script',
      enforced: existsSync(mergeIntegrity),
      code: null,
      detail: 'Merge integrity gate script present',
    }),
  );

  const kernelGating = join(repoRoot, 'scripts/check-kernel-gating.mjs');
  scenarios.push(
    Object.freeze({
      scenarioId: 'kernel-gating-script',
      enforced: existsSync(kernelGating),
      code: null,
      detail: 'Kernel gating enforcement script present',
    }),
  );

  const ciWorkflow = join(repoRoot, '.github/workflows/ci.yml');
  let ciSecretStage = false;
  if (existsSync(ciWorkflow)) {
    const body = readFileSync(ciWorkflow, 'utf8');
    ciSecretStage = /secret-scan|secret scan/i.test(body);
  }
  scenarios.push(
    Object.freeze({
      scenarioId: 'ci-secret-scan-stage',
      enforced: ciSecretStage,
      code: ciSecretStage ? null : 'CI_SECRET_SCAN_MISSING',
      detail: 'CI workflow references secret scanning',
    }),
  );

  const ok = scenarios.every((row) => row.enforced);
  return Object.freeze({
    suiteId: 'supply-chain-integrity',
    title: 'Software Supply-Chain Integrity Evidence',
    scenarios: Object.freeze(scenarios),
    ok,
  });
}