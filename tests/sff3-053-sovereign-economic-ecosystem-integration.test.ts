/**
 * SFF3-053 acceptance — SunRey Sovereign Economic Ecosystem Integration.
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../packages/config/src/flags.ts';
import { lintSff3Boundary } from '../tools/architectural-linter/src/sff3-guards.ts';
import {
  SFF3_ECOSYSTEM_INTEGRATION_POSTURE,
  SFF3_SOVEREIGN_ECONOMIC_ECOSYSTEM_CAPABILITY,
  buildSovereignEcosystemIntegrationAudit,
  buildSovereignEcosystemIntegrationReadinessReport,
  buildSff3EcosystemDependencyGraphSlice,
  loadCanonicalAuthorityMap,
  runAllEcosystemDemonstrations,
  runEcosystemAdversarialScenarios,
  auditRowsWithDuplicateAuthorities,
} from '../packages/sovereign-financial-fabric/src/ecosystem-integration/index.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-053 acceptance — sovereign economic ecosystem integration', () => {
  it('1. simulation posture and canonical documentation', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(SFF3_SOVEREIGN_ECONOMIC_ECOSYSTEM_CAPABILITY.productionActivated, false);
    assert.equal(SFF3_ECOSYSTEM_INTEGRATION_POSTURE.commercialAgreementCannotGrantInformationAccess, true);
    assert.equal(
      existsSync(join(ROOT, 'docs/sovereign-financial-fabric/sff3-053-sovereign-economic-ecosystem-integration.md')),
      true,
    );
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/chunks/sff3-053-sovereign-economic-ecosystem-integration.json')),
      true,
    );
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/sff-3.0/SFF3-053_ECOSYSTEM_INTEGRATION_REPORT.md')),
      true,
    );
    assert.equal(
      existsSync(join(ROOT, 'packages/sovereign-financial-fabric/src/ecosystem-integration/index.ts')),
      true,
    );
    assert.equal(existsSync(join(ROOT, 'packages/sovereign-ecosystem')), false);
    assert.equal(existsSync(join(ROOT, 'packages/ecosystem-integration')), false);
    assert.equal(lintSff3Boundary(ROOT).length, 0);
  });

  it('2. integration audit and authority map', () => {
    const audit = buildSovereignEcosystemIntegrationAudit();
    const subsystems = new Set(audit.map((row) => row.subsystem));
    assert.ok(subsystems.has('NEXUS'));
    assert.ok(subsystems.has('PRISM'));
    assert.ok(subsystems.has('ATLAS'));
    assert.ok(subsystems.has('HIN'));
    assert.ok(subsystems.has('INTEGRATION'));
    assert.equal(auditRowsWithDuplicateAuthorities(audit).length, 0);
    const authorityMap = loadCanonicalAuthorityMap(ROOT);
    assert.ok(authorityMap.authorities.length >= 20);
    assert.ok(authorityMap.authorities.every((a) => a.unique));
  });

  it('3. dependency graph slice', () => {
    const graph = buildSff3EcosystemDependencyGraphSlice(ROOT);
    assert.equal(graph.sff3Reference, 'SFF3-053');
    assert.ok(graph.anchorNodes.length >= 8);
    assert.ok(graph.integrationEdges.length >= 5);
  });

  it('4. readiness report and blockers', () => {
    const report = buildSovereignEcosystemIntegrationReadinessReport(ROOT);
    assert.equal(report.reference, 'SFF3-053');
    assert.equal(report.readyForProductionExecution, false);
    assert.ok(report.releaseSha.length >= 7);
    assert.ok(report.unresolvedBlockers.length > 0);
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/sff-3.0/sff3-053-remaining-blockers.json')),
      true,
    );
  });

  it('5. integrated demonstrations A–E', () => {
    const demos = runAllEcosystemDemonstrations();
    assert.equal(demos.length, 5);
    assert.ok(demos.every((d) => d.ok));
    assert.ok(demos.every((d) => !d.unauthorizedIssuance));
  });

  it('6. adversarial requirements', () => {
    const adversarial = runEcosystemAdversarialScenarios();
    assert.ok(adversarial.length >= 5);
    assert.ok(adversarial.every((row) => row.blocked));
  });
});