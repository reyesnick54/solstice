import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';
import { EvidenceVault } from '@solstice/evidence';
import { createReyBeamOpsEvidenceVaultPort } from '@solstice/persistence';

import { createImmutableApplicationObject } from '../packages/reybeam/src/application/application-object.ts';
import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
} from '../packages/reybeam/src/ids.ts';
import { Money } from '../packages/money/src/money.ts';
import type { ReyBeamOfflineTransferSettlementPorts } from '../packages/reybeam/src/settlement/offline-transfer.ts';
import {
  ReyBeamKillSwitchControlPlane,
  dispatchOfflineTransferSettlement,
} from '../services/reybeam-gateway/src/index.ts';

const NOW = asUtcInstant('2026-12-17T14:30:00.000Z');
const DIGEST = 'e'.repeat(64);

function testObject() {
  return createImmutableApplicationObject({
    object_id: asReyBeamObjectId('obj_kill_switch_1'),
    object_key: asReyBeamObjectKey('key_kill_switch_1'),
    envelope_digest: asReyBeamEnvelopeDigest(DIGEST),
    economic_terms: Object.freeze({
      transfer: Money.fromMinorUnits(1_000n, 'USD'),
      memo: 'kill-switch-test',
    }),
    recipient_authority: Object.freeze({
      recipient_ref: 'recipient_1',
      authority_digest: 'auth_digest',
    }),
    lifetime_deadline: asUtcInstant('2026-12-31T23:59:59.000Z'),
  });
}

describe('ReyBeam Wave 5 kill-switch gateway', () => {
  it('settlement does not reach the Kernel when payments are halted', () => {
    const vault = new EvidenceVault(new FrozenClock(NOW));
    const evidence = createReyBeamOpsEvidenceVaultPort(vault);
    const control = new ReyBeamKillSwitchControlPlane(evidence);
    const engaged = control.flip({
      scope: 'PAYMENTS',
      engaged: true,
      reason: 'halt payments',
      actorKind: 'HUMAN_OPERATOR',
      observedAt: NOW,
    });
    assert.equal(engaged.ok, true);

    let kernelSubmits = 0;
    let journalsPosted = 0;
    const ports: ReyBeamOfflineTransferSettlementPorts = {
      submitOfflineTransferSettlement: () => {
        kernelSubmits += 1;
        throw new Error('kernel must not run when payments are halted');
      },
      verifyExecutionAuthority: () => Object.freeze({ ok: true }),
      postSettlementJournal: () => {
        journalsPosted += 1;
        return Object.freeze({ journalId: 'j_1' });
      },
    };

    const object = testObject();
    const result = dispatchOfflineTransferSettlement({
      control,
      evidence,
      object,
      context: Object.freeze({
        actorId: 'actor_1',
        senderAccountId: 'acct_sender',
        recipientAccountId: 'acct_recipient',
        requestedAt: NOW,
      }),
      facts: Object.freeze({}),
      ports,
      stampKey: 'stamp-key',
    });
    assert.equal(result.kind, 'refused');
    assert.equal(result.decision.status, 'BLOCK');
    assert.equal(kernelSubmits, 0);
    assert.equal(journalsPosted, 0);
    assert.equal(vault.list().length >= 2, true);
  });

  it('agent runtime cannot flip infrastructure kill switches', () => {
    const vault = new EvidenceVault(new FrozenClock(NOW));
    const control = new ReyBeamKillSwitchControlPlane(createReyBeamOpsEvidenceVaultPort(vault));
    const refused = control.flip({
      scope: 'PAYMENTS',
      engaged: false,
      reason: 'agent override attempt',
      actorKind: 'AGENT',
      observedAt: NOW,
    });
    assert.equal(refused.ok, false);
    assert.equal(control.readState().length, 0);
  });
});