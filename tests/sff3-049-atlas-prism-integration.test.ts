/**
 * SFF3-049 acceptance — ATLAS-PRISM unified institutional financial infrastructure.
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../packages/config/src/flags.ts';
import { ATLAS_LIVE_CONNECTIVITY_ENABLED, ATLAS_PRODUCTION_ACTIVE } from '../packages/sunrey-chain/src/atlas/types.ts';
import {
  ATLAS_PRISM_INTEGRATION_POSTURE,
  ATLAS_PRISM_INTEGRATION_RC_CAPABILITY,
} from '../packages/payments/src/atlas-prism-institutional-release-candidate/constants.ts';
import { buildAtlasPrismInstitutionalReleaseCandidateReadinessReport } from '../packages/payments/src/atlas-prism-institutional-release-candidate/readiness-report.ts';
import { buildAtlasPrismIntegrationTruthAudit } from '../packages/payments/src/atlas-prism-institutional-release-candidate/truth-audit.ts';
import { buildAtlasPrismTechnicalIntegrationReport } from '../packages/payments/src/atlas-prism-institutional-release-candidate/integration-report.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-049 — ATLAS-PRISM unified institutional banking and settlement integration', () => {
  it('1. simulation posture and canonical documentation', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(ATLAS_PRODUCTION_ACTIVE, false);
    assert.equal(ATLAS_LIVE_CONNECTIVITY_ENABLED, false);
    assert.equal(ATLAS_PRISM_INTEGRATION_RC_CAPABILITY.productionActivated, false);
    assert.equal(ATLAS_PRISM_INTEGRATION_POSTURE.duplicateRecoveryWorkersForbidden, true);
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/chunks/sff3-049-atlas-prism-institutional-release-candidate.json')),
      true,
    );
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/sff-3.0/SFF3-049_ATLAS_PRISM_INTEGRATION_REPORT.md')),
      true,
    );
    assert.equal(existsSync(join(ROOT, 'docs/operations/sff3-049-atlas-prism-integration.md')), true);
  });

  it('2. integration truth audit through ATLAS, PRISM, and NEXUS baseline', () => {
    const audit = buildAtlasPrismIntegrationTruthAudit(ROOT);
    assert.equal(audit.schemaVersion, 'sff3-atlas-prism-truth-audit-v1');
    assert.equal(audit.sff3049.chunk, 'SFF3-049');
    assert.equal(audit.sff3049.implementationStatus, 'IMPLEMENTED');
    assert.ok(audit.atlasRows.length >= 10);
    assert.ok(audit.prismRows.length >= 10);
    assert.ok(audit.nexusRows.some((row) => row.chunk === 'SFF3-041' && row.implementationStatus === 'NOT_DECLARED'));
    assert.ok(audit.integrationFindings.some((row) => row.category === 'RECOVERY_WORKER_COLLISION'));
  });

  it('3. readiness and technical integration report', () => {
    const readiness = buildAtlasPrismInstitutionalReleaseCandidateReadinessReport(ROOT);
    assert.equal(readiness.readyForLiveRegulatedBanking, false);
    assert.equal(readiness.productionActivated, false);
    assert.ok(readiness.releaseSha.length >= 7);
    const report = buildAtlasPrismTechnicalIntegrationReport(ROOT);
    assert.equal(report.reference, 'SFF3-049');
    assert.ok(report.runtimeCapabilities.length >= 10);
    assert.ok(report.futureProductionActivationRequirements.length > 0);
  });

  it('4. integrated demonstrations A–D', async () => {
    const { runIntegratedAtlasPrismDemonstrations } = await import(
      '../packages/payments/src/atlas-prism-institutional-release-candidate/e2e-scenarios.ts'
    );
    const demo = await runIntegratedAtlasPrismDemonstrations();
    assert.equal(demo.ok, true);
    assert.equal(demo.demonstrationA.ok, true);
    assert.equal(demo.demonstrationB.ok, true);
    assert.equal(demo.demonstrationB.unauthorizedSrIssuance, false);
    assert.equal(demo.demonstrationC.liabilityTracked, true);
    assert.equal(demo.demonstrationC.ok, true);
    assert.equal(demo.demonstrationD.duplicatePrevented, true);
    assert.equal(demo.persistenceRoundTrip, true);
    assert.equal(demo.settlementCertificateIssued, true);
  });
});