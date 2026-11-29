/**
 * SFF3-050 acceptance — NEXUS-PRISM Economic Messaging and Payment Integration.
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../packages/config/src/flags.ts';
import {
  NEXUS_PRISM_ECONOMIC_MESSAGING_PAYMENT_CAPABILITY,
  NEXUS_PRISM_INTEGRATION_POSTURE,
  buildNexusPrismAtlasIntegrationAudit,
  buildNexusPrismEconomicIntegrationReadinessReport,
  runAdversarialScenarios,
  runAllIntegratedDemonstrations,
} from '../packages/sovereign-financial-fabric/src/nexus/economic-messaging-payment-integration/index.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-050 acceptance — NEXUS-PRISM economic messaging and payment', () => {
  it('1. simulation posture and canonical documentation', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(NEXUS_PRISM_ECONOMIC_MESSAGING_PAYMENT_CAPABILITY.productionActivated, false);
    assert.equal(NEXUS_PRISM_INTEGRATION_POSTURE.privateConversationCannotAuthorizeAlone, true);
    assert.equal(
      existsSync(join(ROOT, 'docs/nexus/sff3-050-nexus-prism-economic-messaging-payment.md')),
      true,
    );
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/chunks/sff3-050-nexus-prism-economic-messaging-payment.json')),
      true,
    );
    assert.equal(
      existsSync(
        join(
          ROOT,
          'packages/sovereign-financial-fabric/src/nexus/economic-messaging-payment-integration/index.ts',
        ),
      ),
      true,
    );
    assert.equal(existsSync(join(ROOT, 'packages/nexus-prism-payment')), false);
  });

  it('2. cross-system integration audit', () => {
    const audit = buildNexusPrismAtlasIntegrationAudit();
    const subsystems = new Set(audit.map((row) => row.subsystem));
    assert.ok(subsystems.has('NEXUS'));
    assert.ok(subsystems.has('PRISM'));
    assert.ok(subsystems.has('ATLAS'));
    assert.ok(subsystems.has('CANONICAL'));
  });

  it('3. qualification readiness report', () => {
    const report = buildNexusPrismEconomicIntegrationReadinessReport(ROOT);
    assert.equal(report.reference, 'SFF3-050');
    assert.equal(report.readyForProductionExecution, false);
    assert.ok(report.releaseSha.length >= 7);
    assert.ok(report.unresolvedBlockers.length > 0);
  });

  it('4. integrated demonstrations A–E', () => {
    const demos = runAllIntegratedDemonstrations();
    assert.equal(demos.length, 5);
    assert.ok(demos.every((d) => d.ok));
  });

  it('5. adversarial requirements', () => {
    const adversarial = runAdversarialScenarios();
    assert.ok(adversarial.length >= 5);
    assert.ok(adversarial.every((row) => row.blocked));
  });
});