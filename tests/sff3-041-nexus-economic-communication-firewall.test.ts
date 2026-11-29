import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { describe, it } from 'node:test';

import { FrozenClock } from '../packages/config/src/clock.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import { EvidenceVault } from '../packages/evidence/src/vault.ts';
import {
  ECF_CAPABILITY,
  ECF_CAPABILITY_ID,
  EconomicCommunicationFirewallService,
  runEcfAdversarialScenarios,
  baselineEvaluationInput,
} from '../packages/sovereign-financial-fabric/src/nexus/economic-communication-firewall/index.ts';

describe('SFF3-041 — NEXUS Economic Communication Firewall', () => {
  it('documents ECF without competing nexus security packages', () => {
    assert.equal(existsSync('docs/nexus/sff3-041-nexus-economic-communication-firewall.md'), true);
    assert.equal(existsSync('docs/architecture/chunks/sff3-041-nexus-economic-communication-firewall.json'), true);
    assert.equal(existsSync('packages/nexus-economic-communication-firewall'), false);
    assert.equal(existsSync('packages/nexus-ecf'), false);
    assert.equal(
      existsSync(
        'packages/sovereign-financial-fabric/src/nexus/economic-communication-firewall/index.ts',
      ),
      true,
    );
  });

  it('never issues Execution Authority and seals minimized evidence', () => {
    assert.equal(ECF_CAPABILITY_ID, 'sunrey-nexus-economic-communication-firewall');
    assert.equal(ECF_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(ECF_CAPABILITY.mayPostJournal, false);
    const clock = new FrozenClock(asUtcInstant('2026-11-28T12:00:00.000Z'));
    const evidence = new EvidenceVault(clock);
    const firewall = new EconomicCommunicationFirewallService({ evidence });
    firewall.evaluate(baselineEvaluationInput({ nowUtc: '2026-11-28T12:00:00.000Z' }));
    const row = evidence.list().find((r) => r.kind === 'NEXUS_ECONOMIC_COMMUNICATION_SECURITY_DECISION');
    assert.ok(row);
    const payload = row!.payload as Record<string, unknown>;
    assert.equal(typeof payload.decisionId, 'string');
    assert.equal(typeof payload.messageRef, 'string');
    assert.equal(payload.bodyUtf8, undefined);
  });

  it('passes adversarial qualification scenarios A–M', () => {
    const failed = runEcfAdversarialScenarios().filter((s) => !s.passed);
    assert.deepEqual(failed, []);
  });
});