import { execSync } from 'node:child_process';

import { HELIOS_NEXUS_AUTONOMOUS_COMMERCE_CAPABILITY_ID, HELIOS_NEXUS_COMMERCE_POSTURE } from './constants.ts';
import { runAdversarialCommerceScenarios } from './adversarial.ts';

export type HeliosNexusCommerceReadinessReport = {
  readonly capabilityId: typeof HELIOS_NEXUS_AUTONOMOUS_COMMERCE_CAPABILITY_ID;
  readonly readyForProductionExecution: false;
  readonly releaseSha: string;
  readonly adversarialBlocked: number;
  readonly adversarialTotal: number;
  readonly posture: typeof HELIOS_NEXUS_COMMERCE_POSTURE;
};

export function resolveRepositoryReleaseSha(repoRoot?: string): string {
  try {
    return execSync('git rev-parse --short HEAD', {
      cwd: repoRoot,
      encoding: 'utf8',
    }).trim();
  } catch {
    return 'unknown';
  }
}

export function buildHeliosNexusAutonomousCommerceReadinessReport(
  repoRoot?: string,
): HeliosNexusCommerceReadinessReport {
  const adversarial = runAdversarialCommerceScenarios();
  return Object.freeze({
    capabilityId: HELIOS_NEXUS_AUTONOMOUS_COMMERCE_CAPABILITY_ID,
    readyForProductionExecution: false,
    releaseSha: resolveRepositoryReleaseSha(repoRoot),
    adversarialBlocked: adversarial.filter((row) => row.blocked).length,
    adversarialTotal: adversarial.length,
    posture: HELIOS_NEXUS_COMMERCE_POSTURE,
  });
}