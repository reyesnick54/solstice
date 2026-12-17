import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import type { ReyBeamOpsEvidencePort, ReyBeamOpsEvidenceSealInput } from './evidence-port.ts';
import { refuseReyBeamGatewayIfHalted } from './gateway-admission.ts';
import { evaluateReyBeamKillSwitchHalt } from './kill-switch-evaluate.ts';
import { ReyBeamKillSwitchRegistry } from './kill-switch-registry.ts';
import { REYBEAM_OPS_EVENT_KINDS } from './ops-taxonomy.ts';

const NOW = asUtcInstant('2026-12-17T14:00:00.000Z');

class MemoryOpsEvidence implements ReyBeamOpsEvidencePort {
  readonly sealed: ReyBeamOpsEvidenceSealInput[] = [];
  private seq = 0;

  seal(input: ReyBeamOpsEvidenceSealInput) {
    this.sealed.push(input);
    this.seq += 1;
    return Object.freeze({
      evidenceId: `ev_ops_${this.seq}`,
      kind: input.kind,
    });
  }
}

describe('ReyBeam kill switches', () => {
  it('flipping a capability switch halts exactly that capability', () => {
    const evidence = new MemoryOpsEvidence();
    const registry = new ReyBeamKillSwitchRegistry(evidence);
    const engaged = registry.flipKillSwitch({
      scope: 'PAYMENTS',
      engaged: true,
      reason: 'simulated outage',
      actorKind: 'HUMAN_OPERATOR',
      observedAt: NOW,
    });
    assert.equal(engaged.ok, true);
    const records = registry.snapshot();
    assert.equal(evaluateReyBeamKillSwitchHalt({ capability: 'payments' }, records)?.scope, 'PAYMENTS');
    assert.equal(evaluateReyBeamKillSwitchHalt({ capability: 'messaging' }, records), null);
    assert.equal(evaluateReyBeamKillSwitchHalt({ capability: 'external_relay' }, records), null);
  });

  it('external relay and messaging switches are independent', () => {
    const evidence = new MemoryOpsEvidence();
    const registry = new ReyBeamKillSwitchRegistry(evidence);
    registry.flipKillSwitch({
      scope: 'EXTERNAL_RELAY',
      engaged: true,
      reason: 'relay halt',
      actorKind: 'SYSTEM',
      observedAt: NOW,
    });
    const records = registry.snapshot();
    assert.ok(evaluateReyBeamKillSwitchHalt({ capability: 'external_relay' }, records));
    assert.equal(evaluateReyBeamKillSwitchHalt({ capability: 'messaging' }, records), null);
    assert.equal(evaluateReyBeamKillSwitchHalt({ capability: 'payments' }, records), null);
  });

  it('customer and jurisdiction switches halt every gateway capability for the subject', () => {
    const evidence = new MemoryOpsEvidence();
    const registry = new ReyBeamKillSwitchRegistry(evidence);
    registry.flipKillSwitch({
      scope: 'CUSTOMER',
      targetRef: 'cust_9',
      engaged: true,
      reason: 'customer incident',
      actorKind: 'HUMAN_OPERATOR',
      observedAt: NOW,
    });
    const records = registry.snapshot();
    for (const capability of ['payments', 'messaging', 'external_relay'] as const) {
      const halt = evaluateReyBeamKillSwitchHalt(
        { capability, customerId: 'cust_9' },
        records,
      );
      assert.equal(halt?.scope, 'CUSTOMER');
    }
    assert.equal(
      evaluateReyBeamKillSwitchHalt({ capability: 'payments', customerId: 'cust_other' }, records),
      null,
    );
    registry.flipKillSwitch({
      scope: 'JURISDICTION',
      targetRef: 'GB',
      engaged: true,
      reason: 'regulatory pause',
      actorKind: 'HUMAN_OPERATOR',
      observedAt: NOW,
    });
    const withJurisdiction = registry.snapshot();
    assert.ok(
      evaluateReyBeamKillSwitchHalt(
        { capability: 'messaging', jurisdictionId: 'GB' },
        withJurisdiction,
      ),
    );
  });

  it('agents, AI, and models cannot flip kill switches', () => {
    const evidence = new MemoryOpsEvidence();
    const registry = new ReyBeamKillSwitchRegistry(evidence);
    for (const actorKind of ['AGENT', 'AI', 'MODEL'] as const) {
      const refused = registry.flipKillSwitch({
        scope: 'MESSAGING',
        engaged: true,
        reason: 'agent attempt',
        actorKind,
        observedAt: NOW,
      });
      assert.equal(refused.ok, false);
    }
    assert.equal(registry.snapshot().length, 0);
    assert.equal(evidence.sealed.length, 0);
  });

  it('switch state and every flip are auditable with evidence seals', () => {
    const evidence = new MemoryOpsEvidence();
    const registry = new ReyBeamKillSwitchRegistry(evidence);
    registry.flipKillSwitch({
      scope: 'MESSAGING',
      engaged: true,
      reason: 'halt messaging',
      actorKind: 'HUMAN_OPERATOR',
      observedAt: NOW,
    });
    registry.flipKillSwitch({
      scope: 'MESSAGING',
      engaged: false,
      reason: 'resume messaging',
      actorKind: 'HUMAN_OPERATOR',
      observedAt: NOW,
    });
    const trail = registry.auditTrail();
    assert.equal(trail.length, 2);
    assert.equal(trail[0]?.engaged, true);
    assert.equal(trail[1]?.engaged, false);
    assert.ok(trail[0]!.evidenceRecordId.length > 0);
    assert.equal(evidence.sealed[0]?.kind, REYBEAM_OPS_EVENT_KINDS.KILL_SWITCH_ENGAGED);
    assert.equal(evidence.sealed[1]?.kind, REYBEAM_OPS_EVENT_KINDS.KILL_SWITCH_DISENGAGED);
  });

  it('a halted capability refuses cleanly and settles nothing at the gateway', () => {
    const evidence = new MemoryOpsEvidence();
    const registry = new ReyBeamKillSwitchRegistry(evidence);
    registry.flipKillSwitch({
      scope: 'PAYMENTS',
      engaged: true,
      reason: 'payments off',
      actorKind: 'HUMAN_OPERATOR',
      observedAt: NOW,
    });
    const refusal = refuseReyBeamGatewayIfHalted({
      context: { capability: 'payments' },
      records: registry.snapshot(),
      evidence,
      observedAt: NOW,
      intentId: 'intent_halt_1',
      actionType: 'REYBEAM_OFFLINE_TRANSFER_SETTLEMENT',
    });
    assert.ok(refusal);
    assert.equal(refusal.kernelRefusal.status, 'BLOCK');
    assert.equal(refusal.kernelRefusal.executionAuthority, null);
    assert.equal(refusal.kernelRefusal.evidenceRecordId, refusal.evidenceRecordId);
    const haltSeal = evidence.sealed.find(
      (row) => row.kind === REYBEAM_OPS_EVENT_KINDS.CAPABILITY_HALTED,
    );
    assert.ok(haltSeal);
  });
});