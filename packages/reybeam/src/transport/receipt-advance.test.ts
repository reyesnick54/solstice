import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
} from '../ids.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';
import type { ReyBeamDurableEvidencePort, ReyBeamDurableEvidenceSealInput } from '../durable/evidence-port.ts';
import { ReyBeamDurableEventRecorder } from '../durable/recorder.ts';
import {
  createInMemoryDurableAcceptPort,
  finalizeDurableAccept,
  stageDurableAccept,
} from '../durable/atomic-accept.ts';
import type { CommitGatedReceiptRegistry } from '../durable/receipt-issue.ts';
import {
  advanceReceiptOnTransportMilestone,
  emptyTransportReceiptAdvanceState,
  issuerKindForTransportMilestone,
  receiptScopeForTransportMilestone,
  type TransportStorageMilestone,
} from './receipt-advance.ts';

const DIGEST = asReyBeamEnvelopeDigest('c'.repeat(64));
const ACCEPT_ID = 'accept:wave3-transport';
const OBJECT_KEY = asReyBeamObjectKey('obj:wave3-transport');
const OBJECT_ID = asReyBeamObjectId('obj-id-wave3');
const STAGED_AT = asUtcInstant('2026-03-01T10:00:00.000Z');
const COMMITTED_AT = asUtcInstant('2026-03-01T10:00:01.000Z');
const OBS = asUtcInstant('2026-03-01T10:00:02.000Z');

class CollectingEvidencePort implements ReyBeamDurableEvidencePort {
  readonly sealed: ReyBeamDurableEvidenceSealInput[] = [];
  private seq = 0;

  seal(input: ReyBeamDurableEvidenceSealInput) {
    this.sealed.push(input);
    this.seq += 1;
    return Object.freeze({ evidenceId: `ev_${this.seq}`, kind: input.kind });
  }
}

function milestoneReceipt(
  milestone: TransportStorageMilestone,
  receiptId: string,
  issuerIdentity: string,
  issuerSequence: string,
): ScopedReceipt {
  return {
    receipt_id: receiptId,
    object_key: OBJECT_KEY,
    envelope_digest: DIGEST,
    issuer_identity: issuerIdentity,
    authorized_scope: receiptScopeForTransportMilestone(milestone),
    issuer_sequence: issuerSequence,
    observation_time: OBS,
    time_quality: 'NTP_SYNCED',
    retention_terms: { policy_id: 'reybeam/wave3', min_retention_until: null },
    result_or_evidence_reference: { kind: 'none' },
    authentication: {
      scheme: 'sim-ed25519',
      public_key_id: 'key:test',
      signature: 'sig:test',
    },
  };
}

function commitFixtureAccept(port: ReturnType<typeof createInMemoryDurableAcceptPort>['port']) {
  assert.equal(
    stageDurableAccept(port, { accept_id: ACCEPT_ID, object_key: OBJECT_KEY, envelope_digest: DIGEST }, STAGED_AT)
      .ok,
    true,
  );
  assert.equal(finalizeDurableAccept(port, ACCEPT_ID, COMMITTED_AT).ok, true);
}

describe('ReyBeam transport receipt scope advancement', () => {
  for (const milestone of ['local_queued', 'relay_stored', 'recipient_stored'] as const) {
    it(`advances exactly ${receiptScopeForTransportMilestone(milestone)} for ${milestone}`, () => {
      const { port } = createInMemoryDurableAcceptPort();
      commitFixtureAccept(port);
      const evidencePort = new CollectingEvidencePort();
      const recorder = new ReyBeamDurableEventRecorder(evidencePort);

      const milestones: TransportStorageMilestone[] = ['local_queued', 'relay_stored', 'recipient_stored'];
      const index = milestones.indexOf(milestone);
      let state = emptyTransportReceiptAdvanceState();
      let registry: CommitGatedReceiptRegistry | null = null;

      for (let i = 0; i <= index; i += 1) {
        const step = milestones[i]!;
        const issuer =
          step === 'recipient_stored' ? 'issuer:recipient-device' : 'issuer:relay-node';
        const advanced = advanceReceiptOnTransportMilestone(port, registry, state, {
          accept_id: ACCEPT_ID,
          object_id: OBJECT_ID,
          object_key: OBJECT_KEY,
          envelope_digest: DIGEST,
          milestone: step,
          receipt: milestoneReceipt(step, `rcpt-${step}`, issuer, String(i + 1)),
          observed_at: OBS,
        }, recorder);
        assert.equal(advanced.ok, true, `expected ${step} to succeed`);
        if (!advanced.ok) {
          return;
        }
        state = advanced.value.state;
        registry = advanced.value.registry;
        if (i === index) {
          assert.equal(advanced.value.receipt.authorized_scope, receiptScopeForTransportMilestone(milestone));
        }
      }
      assert.equal(registry?.receipts_by_scope.size, index + 1);
    });
  }

  it('keeps receipt scopes monotonic across milestones', () => {
    const { port } = createInMemoryDurableAcceptPort();
    commitFixtureAccept(port);
    const recorder = new ReyBeamDurableEventRecorder(new CollectingEvidencePort());

    let state = emptyTransportReceiptAdvanceState();
    let registry: CommitGatedReceiptRegistry | null = null;

    const local = advanceReceiptOnTransportMilestone(port, registry, state, {
      accept_id: ACCEPT_ID,
      object_id: OBJECT_ID,
      object_key: OBJECT_KEY,
      envelope_digest: DIGEST,
      milestone: 'local_queued',
      receipt: milestoneReceipt('local_queued', 'rcpt-local', 'issuer:relay', '1'),
      observed_at: OBS,
    }, recorder);
    assert.equal(local.ok, true);
    if (!local.ok) {
      return;
    }
    state = local.value.state;
    registry = local.value.registry;

    const relay = advanceReceiptOnTransportMilestone(port, registry, state, {
      accept_id: ACCEPT_ID,
      object_id: OBJECT_ID,
      object_key: OBJECT_KEY,
      envelope_digest: DIGEST,
      milestone: 'relay_stored',
      receipt: milestoneReceipt('relay_stored', 'rcpt-relay', 'issuer:relay', '2'),
      observed_at: OBS,
    }, recorder);
    assert.equal(relay.ok, true);
    if (!relay.ok) {
      return;
    }

    const regression = advanceReceiptOnTransportMilestone(port, relay.value.registry, relay.value.state, {
      accept_id: ACCEPT_ID,
      object_id: OBJECT_ID,
      object_key: OBJECT_KEY,
      envelope_digest: DIGEST,
      milestone: 'local_queued',
      receipt: milestoneReceipt('local_queued', 'rcpt-local-again', 'issuer:relay', '3'),
      observed_at: OBS,
    }, recorder);
    assert.equal(regression.ok, false);
    if (!regression.ok) {
      assert.equal(regression.error.code, 'SCOPE_REGRESSION');
    }
  });

  it('seals exactly one evidence entry per new scope advancement', () => {
    const { port } = createInMemoryDurableAcceptPort();
    commitFixtureAccept(port);
    const evidencePort = new CollectingEvidencePort();
    const recorder = new ReyBeamDurableEventRecorder(evidencePort);

    let state = emptyTransportReceiptAdvanceState();
    let registry: CommitGatedReceiptRegistry | null = null;

    const steps: TransportStorageMilestone[] = ['local_queued', 'relay_stored', 'recipient_stored'];
    for (const [index, milestone] of steps.entries()) {
      const issuer = milestone === 'recipient_stored' ? 'issuer:recipient' : 'issuer:relay';
      const advanced = advanceReceiptOnTransportMilestone(port, registry, state, {
        accept_id: ACCEPT_ID,
        object_id: OBJECT_ID,
        object_key: OBJECT_KEY,
        envelope_digest: DIGEST,
        milestone,
        receipt: milestoneReceipt(milestone, `rcpt-evidence-${index}`, issuer, String(index + 1)),
        observed_at: OBS,
      }, recorder);
      assert.equal(advanced.ok, true);
      if (!advanced.ok) {
        return;
      }
      state = advanced.value.state;
      registry = advanced.value.registry;
      assert.equal(advanced.value.evidence !== null, true);
    }

    assert.equal(evidencePort.sealed.length, 3);
    for (const sealed of evidencePort.sealed) {
      assert.equal(sealed.envelope_digest, DIGEST);
      assert.ok(
        sealed.payload.authorized_scope === 'LOCAL_QUEUED' ||
          sealed.payload.authorized_scope === 'RELAY_STORED' ||
          sealed.payload.authorized_scope === 'RECIPIENT_STORED',
      );
    }

    const replay = advanceReceiptOnTransportMilestone(port, registry, state, {
      accept_id: ACCEPT_ID,
      object_id: OBJECT_ID,
      object_key: OBJECT_KEY,
      envelope_digest: DIGEST,
      milestone: 'recipient_stored',
      receipt: milestoneReceipt('recipient_stored', 'rcpt-evidence-2', 'issuer:recipient', '3'),
      observed_at: OBS,
    }, recorder);
    assert.equal(replay.ok, true);
    if (replay.ok) {
      assert.equal(replay.value.idempotent_replay, true);
      assert.equal(replay.value.evidence, null);
    }
    assert.equal(evidencePort.sealed.length, 3);
  });

  it('never emits READ_OR_HUMAN_ACK from transport milestone advancement', () => {
    const { port } = createInMemoryDurableAcceptPort();
    commitFixtureAccept(port);
    const recorder = new ReyBeamDurableEventRecorder(new CollectingEvidencePort());
    const state = emptyTransportReceiptAdvanceState();

    const forbidden = advanceReceiptOnTransportMilestone(port, null, state, {
      accept_id: ACCEPT_ID,
      object_id: OBJECT_ID,
      object_key: OBJECT_KEY,
      envelope_digest: DIGEST,
      milestone: 'local_queued',
      receipt: {
        ...milestoneReceipt('local_queued', 'rcpt-human', 'issuer:relay', '1'),
        authorized_scope: 'READ_OR_HUMAN_ACK',
      },
      observed_at: OBS,
    }, recorder);
    assert.equal(forbidden.ok, false);
    if (!forbidden.ok) {
      assert.equal(forbidden.error.code, 'TRANSPORT_FORBIDDEN_SCOPE');
    }
  });

  it('requires the issuer kind authorized for each milestone scope', () => {
    assert.equal(issuerKindForTransportMilestone('local_queued'), 'TRANSPORT');
    assert.equal(issuerKindForTransportMilestone('relay_stored'), 'TRANSPORT');
    assert.equal(issuerKindForTransportMilestone('recipient_stored'), 'RECIPIENT');
  });
});