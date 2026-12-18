import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant, type Jurisdiction } from '@solstice/domain';
import { Money } from '@solstice/money';
import { createSimulationPolicyEngine } from './create.ts';
import {
  REYBEAM_OFFLINE_POLICY_REASON_CODES,
  REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION,
} from './reybeam-offline-pack-rules.ts';

const NOW = asUtcInstant('2026-06-01T12:00:00.000Z');

function evaluateReyBeam(input: {
  readonly transferMinor: bigint;
  readonly deviceSpendBefore?: bigint;
  readonly beamsInWindow?: number;
  readonly delegationActive?: boolean;
  readonly corridorId?: string;
  readonly corridorSimulationEnabled?: boolean;
}) {
  const engine = createSimulationPolicyEngine();
  const amount = Money.fromMinorUnits(input.transferMinor, 'USD');
  const after = (input.deviceSpendBefore ?? 0n) + input.transferMinor;
  return engine.evaluateFacts(
    {
      actor: { id: 'operator_1', capabilities: [REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION] },
      actionType: REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION,
      jurisdiction: 'GB' as Jurisdiction,
      customer: {
        id: 'cust_1',
        status: 'ACTIVE',
        jurisdiction: 'GB',
        legalEntityId: 'le_solstice_uk_ltd',
        residency: 'GB',
        verification: { kycState: 'VERIFIED', kycRecordVersion: 1 },
      } as never,
      product: {
        id: 'prod_demand_usd_gb',
        status: 'ACTIVE',
        accountClass: 'DEMAND',
        jurisdiction: 'GB',
        currency: 'USD',
        legalEntityId: 'le_solstice_uk_ltd',
      } as never,
      legalEntity: { id: 'le_solstice_uk_ltd', status: 'ACTIVE', jurisdiction: 'GB' } as never,
      amount,
      ...(input.corridorId !== undefined ? { corridorId: input.corridorId } : {}),
      ...(input.corridorSimulationEnabled !== undefined
        ? { corridorSimulationEnabled: input.corridorSimulationEnabled }
        : {}),
      reybeamOffline: Object.freeze({
        deviceId: 'dev_policy_test',
        deviceSpendMinorBeforeUnits: (input.deviceSpendBefore ?? 0n).toString(),
        deviceSpendAfterMinorUnits: after.toString(),
        perDeviceCapMinorUnits: '100000',
        beamsInSyncWindow: input.beamsInWindow ?? 0,
        maxBeamsPerSyncWindow: 10,
        delegationActive: input.delegationActive ?? true,
      }),
    },
    NOW,
  );
}

describe('ReyBeam offline transfer jurisdiction pack rules', () => {
  it('allows exactly at the per-device cap', () => {
    const result = evaluateReyBeam({ transferMinor: 100_000n });
    assert.equal(result.decision, 'ALLOW');
  });

  it('blocks one minor unit above the cap', () => {
    const result = evaluateReyBeam({ transferMinor: 100_001n });
    assert.equal(result.decision, 'BLOCK');
    assert.equal(result.reasonCodes.includes(REYBEAM_OFFLINE_POLICY_REASON_CODES.DEVICE_CAP), true);
  });

  it('blocks aggregate device spend evasion', () => {
    const result = evaluateReyBeam({ transferMinor: 40_000n, deviceSpendBefore: 61_000n });
    assert.equal(result.decision, 'BLOCK');
    assert.equal(result.reasonCodes.includes(REYBEAM_OFFLINE_POLICY_REASON_CODES.DEVICE_CAP), true);
  });
});