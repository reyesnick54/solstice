import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  MESSAGING_CONFORMANCE_FIXTURE_NOW,
  REYBEAM_MESSAGING_CONFORMANCE_QUALIFIED,
  createMessagingSimulator,
  moneyRequestSettlesOnMessagingPath,
  runReyBeamMessagingConformanceSuite,
} from '../src/index.ts';

describe('ReyBeam Wave 4 messaging conformance suite', () => {
  it('qualifies the messaging simulator adapter', async () => {
    const port = createMessagingSimulator({
      adapter_id: 'messaging-sim-conformance',
      recipient_home_cell: 'EU',
      approved_senders: ['sender.alice'],
    });
    const suite = await runReyBeamMessagingConformanceSuite(port);
    assert.equal(suite.marker, REYBEAM_MESSAGING_CONFORMANCE_QUALIFIED);
    assert.equal(suite.qualified, true, JSON.stringify(suite.cases));
    assert.equal(
      suite.cases.every((row) => row.passed),
      true,
    );
  });

  it('keeps delivery distinct from read and never settles money requests on messaging', async () => {
    assert.equal(moneyRequestSettlesOnMessagingPath(), false);
    const port = createMessagingSimulator({ approved_senders: ['sender.alice'] });
    const delivered = await port.send({
      message_id: 'msg-semantics',
      sender_ref: 'sender.alice',
      recipient_ref: 'recipient.bob',
      kind: 'text',
      plaintext_body: Uint8Array.from(Buffer.from('semantics', 'utf8')),
    });
    assert.equal(delivered.ok, true);
    if (!delivered.ok) {
      throw new Error('expected delivery');
    }
    assert.equal(delivered.record.delivery.phase, 'delivered');
    assert.equal(delivered.record.delivery.read_at, null);
    const read = await port.markRead('msg-semantics', MESSAGING_CONFORMANCE_FIXTURE_NOW);
    assert.ok(read);
    assert.equal(read?.phase, 'read');
  });

  it('rejects federation residency breach in the simulator', async () => {
    const port = createMessagingSimulator({
      recipient_home_cell: 'EU',
      processing_cell: 'US',
      approved_senders: ['sender.alice'],
    });
    const outcome = await port.send({
      message_id: 'msg-residency',
      sender_ref: 'sender.alice',
      recipient_ref: 'recipient.bob',
      kind: 'text',
      plaintext_body: Uint8Array.from(Buffer.from('residency', 'utf8')),
    });
    assert.equal(outcome.ok, false);
    if (outcome.ok) {
      throw new Error('expected residency rejection');
    }
    assert.equal(outcome.code, 'RESIDENCY_REJECTED');
  });
});