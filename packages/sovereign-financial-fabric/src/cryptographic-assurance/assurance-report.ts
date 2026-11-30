import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { SFF3_056_REFERENCE } from './constants.ts';
import { CRYPTOGRAPHIC_ASSET_REGISTRY } from './asset-registry.ts';
import { commitmentAuditPasses } from './commitment-audit.ts';
import { nexusE2eAuditPasses } from './nexus-e2e-audit.ts';
import { negativeVectorsPass } from './negative-vectors.ts';
import { noFalseProductionPqClaims } from './pqc-experiments.ts';
import { randomnessAuditPasses } from './randomness-audit.ts';
import { allRegisteredPurposesAreKnown, messagingCredentialGrantsFinancialAuthority } from './key-separation.ts';

export type CryptographicAssuranceReport = {
  readonly reference: typeof SFF3_056_REFERENCE;
  readonly generatedAt: string;
  readonly environment: 'simulation';
  readonly assetCount: number;
  readonly verifiedControls: readonly string[];
  readonly identifiedWeaknesses: readonly string[];
  readonly completedRemediation: readonly string[];
  readonly experimentalPqClassified: boolean;
  readonly remainingMigrationRequirements: readonly string[];
  readonly independentAuditRequired: readonly string[];
  readonly releaseQualificationBlocked: boolean;
};

export function buildCryptographicAssuranceReport(repoRoot?: string): CryptographicAssuranceReport {
  const root = repoRoot ?? join(import.meta.dirname, '..', '..', '..', '..');
  const verified: string[] = [];
  const weaknesses: string[] = [];
  const remediation: string[] = [];
  const remaining: string[] = [];
  const auditRequired: string[] = [
    'Independent cryptographic review of production HSM/KMS selection',
    'RFC 9420 MLS interoperability assessment before production NEXUS claim',
    'Counsel review of institutional credential PQ migration',
  ];

  if (nexusE2eAuditPasses()) {
    verified.push('NEXUS E2E encryption audit passed or limitations documented');
  } else {
    weaknesses.push('NEXUS E2E encryption audit failure');
  }

  if (commitmentAuditPasses()) {
    verified.push('SFF3 commitment registry uses domain separation and canonical encoding');
  }

  if (randomnessAuditPasses()) {
    verified.push('CSPRNG sources audited; insecure fallbacks rejected');
  }

  if (!messagingCredentialGrantsFinancialAuthority('NEXUS_MESSAGING_DEVICE')) {
    verified.push('Messaging credentials do not grant financial execution');
  } else {
    weaknesses.push('Messaging credential could grant financial authority');
  }

  if (allRegisteredPurposesAreKnown()) {
    verified.push('Key separation matrix purposes are registered');
  }

  if (negativeVectorsPass()) {
    verified.push('Negative signature validation vectors pass');
    remediation.push('Downgrade and revoked credential rejection implemented');
  } else {
    weaknesses.push('Negative signature vectors failing');
  }

  if (noFalseProductionPqClaims()) {
    verified.push('PQC experiments truthfully classified as sandbox-only');
    remediation.push('Standards-based noble-post-quantum labeled TESTNET_APPROVED');
  }

  if (!existsSync(join(root, 'docs/security/cryptographic-inventory.md'))) {
    weaknesses.push('Missing canonical cryptographic inventory documentation');
  } else {
    verified.push('Canonical inventory documented at docs/security/cryptographic-inventory.md');
  }

  remaining.push('OpenMLS production binding');
  remaining.push('Production PQ provider selection and HSM qualification');
  remaining.push('Hybrid-required height activation on mainnet rehearsal');

  const blocked = weaknesses.length > 0;

  return Object.freeze({
    reference: SFF3_056_REFERENCE,
    generatedAt: new Date().toISOString(),
    environment: 'simulation',
    assetCount: CRYPTOGRAPHIC_ASSET_REGISTRY.length,
    verifiedControls: Object.freeze(verified),
    identifiedWeaknesses: Object.freeze(weaknesses),
    completedRemediation: Object.freeze(remediation),
    experimentalPqClassified: noFalseProductionPqClaims(),
    remainingMigrationRequirements: Object.freeze(remaining),
    independentAuditRequired: Object.freeze(auditRequired),
    releaseQualificationBlocked: blocked,
  });
}