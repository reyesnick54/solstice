import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { ReyBeamLogicalClock, ReyBeamThreadMessage } from './thread.ts';
import {
  asReyBeamThreadId,
  compareReyBeamThreadMessageOrder,
  createReyBeamThreadKey,
  emptyReyBeamThreadCatalog,
  groupReyBeamThreadMessages,
  ingestReyBeamThreadMessage,
  serializeReyBeamThreadKey,
  sortReyBeamThreadMessages,
  threadMessageReplyReferencesParent,
} from './thread.ts';

function clock(counter: bigint, originRef: string): ReyBeamLogicalClock {
  return Object.freeze({ counter, originRef });
}

function message(input: {
  objectId: string;
  threadId: string;
  participants: readonly string[];
  logicalClock: ReyBeamLogicalClock;
  parentObjectId?: string | null;
  deviceCreatedAtUnixSeconds?: bigint;
}): ReyBeamThreadMessage {
  const key = createReyBeamThreadKey(input.threadId, input.participants);
  assert.equal(key.ok, true);
  if (!key.ok) {
    throw new Error('thread key');
  }
  return Object.freeze({
    objectId: input.objectId,
    threadKey: key.value,
    logicalClock: input.logicalClock,
    parentObjectId: input.parentObjectId ?? null,
    ...(input.deviceCreatedAtUnixSeconds !== undefined
      ? { deviceCreatedAtUnixSeconds: input.deviceCreatedAtUnixSeconds }
      : {}),
  });
}

describe('ReyBeam thread model', () => {
  it('groups messages into threads by participants and thread id', () => {
    const aliceBobThread = message({
      objectId: 'obj:root-1',
      threadId: 'conv:alice-bob',
      participants: ['hin:alice.offline.v0', 'hin:bob.offline.v0'],
      logicalClock: clock(1n, 'device:alice'),
    });
    const aliceBobReply = message({
      objectId: 'obj:reply-1',
      threadId: 'conv:alice-bob',
      participants: ['hin:bob.offline.v0', 'hin:alice.offline.v0'],
      logicalClock: clock(2n, 'device:bob'),
      parentObjectId: 'obj:root-1',
    });
    const aliceCarolThread = message({
      objectId: 'obj:carol-1',
      threadId: 'conv:alice-carol',
      participants: ['hin:alice.offline.v0', 'hin:carol.offline.v0'],
      logicalClock: clock(1n, 'device:alice'),
    });
    const otherThreadId = message({
      objectId: 'obj:other-thread',
      threadId: 'conv:other',
      participants: ['hin:alice.offline.v0', 'hin:bob.offline.v0'],
      logicalClock: clock(1n, 'device:alice'),
    });

    const grouped = groupReyBeamThreadMessages([
      aliceBobReply,
      aliceCarolThread,
      aliceBobThread,
      otherThreadId,
    ]);
    assert.equal(grouped.ok, true);
    if (!grouped.ok) {
      throw new Error('group failed');
    }
    const catalog = grouped.value;
    assert.equal(catalog.threads.size, 3);

    const abKey = serializeReyBeamThreadKey(aliceBobThread.threadKey);
    const abThread = catalog.threads.get(abKey);
    assert.ok(abThread);
    assert.equal(abThread.messages.length, 2);
    assert.equal(abThread.messages[0]!.objectId, 'obj:root-1');
    assert.equal(abThread.messages[1]!.objectId, 'obj:reply-1');

    const acKey = serializeReyBeamThreadKey(aliceCarolThread.threadKey);
    assert.equal(catalog.threads.get(acKey)?.messages.length, 1);
  });

  it('orders out-of-order arrivals deterministically by logical clock', () => {
    const m1 = message({
      objectId: 'obj:a',
      threadId: 'conv:1',
      participants: ['hin:alice', 'hin:bob'],
      logicalClock: clock(3n, 'device:bob'),
    });
    const m2 = message({
      objectId: 'obj:b',
      threadId: 'conv:1',
      participants: ['hin:alice', 'hin:bob'],
      logicalClock: clock(1n, 'device:alice'),
    });
    const m3 = message({
      objectId: 'obj:c',
      threadId: 'conv:1',
      participants: ['hin:alice', 'hin:bob'],
      logicalClock: clock(2n, 'device:alice'),
    });

    const arrivalOrders = [
      [m1, m2, m3],
      [m3, m1, m2],
      [m2, m3, m1],
    ] as const;

    const expectedOrder = ['obj:b', 'obj:c', 'obj:a'];
    const serializedResults: string[][] = [];

    for (const batch of arrivalOrders) {
      let catalog = emptyReyBeamThreadCatalog();
      for (const item of batch) {
        const next = ingestReyBeamThreadMessage(catalog, item);
        assert.equal(next.ok, true);
        if (!next.ok) {
          throw new Error('ingest');
        }
        catalog = next.value;
      }
      const key = serializeReyBeamThreadKey(m1.threadKey);
      const thread = catalog.threads.get(key);
      assert.ok(thread);
      serializedResults.push(thread.messages.map((m) => m.objectId));
    }

    for (const ids of serializedResults) {
      assert.deepEqual(ids, expectedOrder);
    }

    const sortedIds = sortReyBeamThreadMessages([m1, m2, m3]).map((m) => m.objectId);
    assert.deepEqual(sortedIds, expectedOrder);
  });

  it('records a reply parent object reference in the same thread', () => {
    const root = message({
      objectId: 'obj:parent',
      threadId: 'conv:reply-test',
      participants: ['hin:alice', 'hin:bob'],
      logicalClock: clock(10n, 'device:alice'),
    });
    const reply = message({
      objectId: 'obj:child',
      threadId: 'conv:reply-test',
      participants: ['hin:bob', 'hin:alice'],
      logicalClock: clock(11n, 'device:bob'),
      parentObjectId: 'obj:parent',
    });

    let catalog = emptyReyBeamThreadCatalog();
    for (const item of [root, reply]) {
      const next = ingestReyBeamThreadMessage(catalog, item);
      assert.equal(next.ok, true);
      if (!next.ok) {
        throw new Error('ingest');
      }
      catalog = next.value;
    }

    assert.equal(threadMessageReplyReferencesParent(reply, catalog), true);
    assert.equal(reply.parentObjectId, 'obj:parent');
    const wrongParent = ingestReyBeamThreadMessage(
      catalog,
      message({
        objectId: 'obj:orphan',
        threadId: 'conv:reply-test',
        participants: ['hin:alice', 'hin:bob'],
        logicalClock: clock(12n, 'device:bob'),
        parentObjectId: 'obj:missing',
      }),
    );
    assert.equal(wrongParent.ok, false);
    if (wrongParent.ok) {
      throw new Error('expected parent failure');
    }
    assert.equal(wrongParent.error.code, 'PARENT_NOT_FOUND');
  });

  it('does not reorder by wall-clock skew when logical clocks are authoritative', () => {
    const logicallyEarlier = message({
      objectId: 'obj:logical-first',
      threadId: 'conv:skew',
      participants: ['hin:alice', 'hin:bob'],
      logicalClock: clock(5n, 'device:alice'),
      deviceCreatedAtUnixSeconds: 9_999_999_999n,
    });
    const logicallyLater = message({
      objectId: 'obj:logical-second',
      threadId: 'conv:skew',
      participants: ['hin:alice', 'hin:bob'],
      logicalClock: clock(50n, 'device:bob'),
      deviceCreatedAtUnixSeconds: 1_000n,
    });

    assert.ok(
      compareReyBeamThreadMessageOrder(logicallyEarlier, logicallyLater) < 0,
      'logical clock order must ignore device wall time',
    );

    const grouped = groupReyBeamThreadMessages([logicallyLater, logicallyEarlier]);
    assert.equal(grouped.ok, true);
    if (!grouped.ok) {
      throw new Error('group');
    }
    const key = serializeReyBeamThreadKey(logicallyEarlier.threadKey);
    const thread = grouped.value.threads.get(key);
    assert.ok(thread);
    assert.deepEqual(
      thread.messages.map((m) => m.objectId),
      ['obj:logical-first', 'obj:logical-second'],
    );
  });

  it('canonicalizes participant order for thread keys', () => {
    const keyA = createReyBeamThreadKey('conv:x', ['hin:z', 'hin:a', 'hin:m']);
    const keyB = createReyBeamThreadKey('conv:x', ['hin:a', 'hin:m', 'hin:z']);
    assert.equal(keyA.ok && keyB.ok, true);
    if (!keyA.ok || !keyB.ok) {
      throw new Error('keys');
    }
    assert.equal(serializeReyBeamThreadKey(keyA.value), serializeReyBeamThreadKey(keyB.value));
    assert.deepEqual(keyA.value.participants, ['hin:a', 'hin:m', 'hin:z']);
    assert.equal(keyA.value.threadId, asReyBeamThreadId('conv:x'));
  });
});