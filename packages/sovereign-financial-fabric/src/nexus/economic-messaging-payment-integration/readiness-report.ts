import { execSync } from 'node:child_process';
import { join } from 'node:path';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '@solstice/config';

import { NEXUS_PRISM_ECONOMIC_MESSAGING_PAYMENT_CAPABILITY } from './constants.ts';
import { buildNexusPrismAtlasIntegrationAudit } from './integration-audit.ts';

export type NexusPrismEconomicIntegrationReadinessReport = {
  readonly reference: 'SFF3-050';
  readonly releaseSha: string;
  readonly environment: string;
  readonly livePaymentsEnabled: boolean;
  readonly readyForProductionExecution: false;
  readonly capability: typeof NEXUS_PRISM_ECONOMIC_MESSAGING_PAYMENT_CAPABILITY;
  readonly integratedCapabilities: readonly string[];
  readonly unresolvedBlockers: readonly string[];
  readonly productionActivationDependencies: readonly string[];
  readonly integrationAuditRows: ReturnType<typeof buildNexusPrismAtlasIntegrationAudit>;
};

export function resolveRepositoryReleaseSha(repoRoot: string): string {
  try {
    return execSync('git rev-parse HEAD', { cwd: repoRoot, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

export function buildNexusPrismEconomicIntegrationReadinessReport(
  repoRoot: string = join(import.meta.dirname, '../../../../..'),
): NexusPrismEconomicIntegrationReadinessReport {
  return Object.freeze({
    reference: 'SFF3-050',
    releaseSha: resolveRepositoryReleaseSha(repoRoot),
    environment: ENVIRONMENT,
    livePaymentsEnabled: LIVE_PAYMENTS_ENABLED,
    readyForProductionExecution: false,
    capability: NEXUS_PRISM_ECONOMIC_MESSAGING_PAYMENT_CAPABILITY,
    integratedCapabilities: Object.freeze([
      'sunrey-nexus-economic-message-protocol',
      'sunrey-nexus-proof-of-economic-intent',
      'sunrey-prism-economic-settlement-capsule',
      'sunrey-prism-infrastructure-release-candidate',
      'sunrey-atlas-settlement-certificate',
    ]),
    unresolvedBlockers: Object.freeze([
      'Live regulated payment corridors remain disabled',
      'Production Execution Authority and mainnet activation require separate ceremony',
      'External stablecoin providers remain sandbox fixtures only',
    ]),
    productionActivationDependencies: Object.freeze([
      'Chunk 164 launch freeze authorization',
      'Chunk 165 multi-party ceremony',
      'Chunk 166 staged capability activation',
      'PRISM provider certification for target corridors',
    ]),
    integrationAuditRows: buildNexusPrismAtlasIntegrationAudit(),
  });
}