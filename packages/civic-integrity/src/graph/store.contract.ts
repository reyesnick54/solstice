import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { TestContext } from 'node:test';

import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import type { CegEdge } from './edges.ts';
import type { CegNode, CegSubjectNode } from './nodes.ts';
import { supersedeCegNode } from './nodes.ts';
import type { CegStorePort } from './port.ts';

const T0 = asUtcInstant('2026-01-01T00:00:00.000Z');
const T1 = asUtcInstant('2026-01-02T00:00:00.000Z');
const T15 = asUtcInstant('2026-01-02T12:00:00.000Z');
const T2 = asUtcInstant('2026-01-03T00:00:00.000Z');

function subject(overrides: Partial<CegSubjectNode> & Pick<CegSubjectNode, 'nodeId'>): CegSubjectNode {
  return Object.freeze({
    kind: 'SUBJECT',
    subjectType: 'INSTITUTION',
    institutionRef: 'institution:gb-parliament',
    displayLabel: 'UK Parliament',
    legalReviewState: 'RESEARCH_REQUIRED',
    validTime: T0,
    knowableAt: T0,
    recordedAt: T1,
    version: 0n,
    ...overrides,
  });
}

function bindsEdge(overrides: Partial<CegEdge> & Pick<CegEdge, 'edgeId' | 'fromNodeId' | 'toNodeId'>): CegEdge {
  return Object.freeze({
    kind: 'BINDS',
    validTime: T0,
    knowableAt: T0,
    recordedAt: T1,
    version: 0n,
    ...overrides,
  }) as CegEdge;
}

async function storeApi(store: CegStorePort) {
  return {
    appendNode: async (node: CegNode) => {
      const result = await store.appendNode(node);
      assert.equal(result.ok, true, `appendNode failed: ${JSON.stringify(result)}`);
    },
    appendEdge: async (edge: CegEdge) => {
      const result = await store.appendEdge(edge);
      assert.equal(result.ok, true, `appendEdge failed: ${JSON.stringify(result)}`);
    },
    asKnown: (at: UtcInstant) => store.asKnown(at),
    asPublished: (at: UtcInstant) => store.asPublished(at),
    validAt: (at: UtcInstant) => store.validAt(at),
  };
}

export async function runCegStoreContractSuite(
  createStore: () => CegStorePort | Promise<CegStorePort>,
): Promise<void> {
  const store = await storeApi(await createStore());
  const prior = subject({
    nodeId: 'subject-rev-a',
    version: 1n,
    displayLabel: 'Label before correction',
    recordedAt: T1,
  });
  const { successor } = supersedeCegNode({ nodes: new Map() }, prior, {
    ...subject({
      nodeId: 'subject-rev-b',
      displayLabel: 'Label after correction',
      recordedAt: T2,
    }),
    version: 2n,
  });
  await store.appendNode(prior);
  await store.appendNode(successor);

  const before = await store.asKnown(T15);
  assert.equal(before.nodes.length, 1);
  assert.equal(before.nodes[0]?.kind, 'SUBJECT');
  if (before.nodes[0]?.kind === 'SUBJECT') {
    assert.equal(before.nodes[0].displayLabel, 'Label before correction');
  }

  const after = await store.asKnown(T2);
  assert.equal(after.nodes.length, 1);
  if (after.nodes[0]?.kind === 'SUBJECT') {
    assert.equal(after.nodes[0].displayLabel, 'Label after correction');
  }
  assert.notEqual(before.digest, after.digest);

  const fresh = await createStore();
  const bad = subject({
    nodeId: 'subject-non-canonical',
    recordedAt: asUtcInstant('2026-01-01T00:00:00Z'),
  });
  const reject = await fresh.appendNode(bad);
  assert.equal(reject.ok, false);
  if (reject.ok) {
    throw new Error('expected failure');
  }
  assert.equal(reject.code, 'NON_CANONICAL_INSTANT');

  const seeds = [
    subject({ nodeId: 'subject-a', institutionRef: 'institution:a' }),
    subject({ nodeId: 'subject-b', institutionRef: 'institution:b' }),
    subject({ nodeId: 'subject-c', institutionRef: 'institution:c' }),
    subject({ nodeId: 'subject-d', institutionRef: 'institution:d' }),
  ];
  const orders = [
    [0, 1, 2, 3],
    [3, 1, 0, 2],
    [2, 0, 3, 1],
    [1, 3, 2, 0],
  ];
  let referenceDigest: string | null = null;
  for (const order of orders) {
    const ordered = await storeApi(await createStore());
    for (const index of order) {
      const node = seeds[index];
      assert.ok(node);
      await ordered.appendNode(node);
      const to = `target-${index}`;
      await ordered.appendNode(
        subject({
          nodeId: to,
          institutionRef: `institution:target-${index}`,
        }),
      );
      await ordered.appendEdge(
        bindsEdge({
          edgeId: `edge-${index}`,
          fromNodeId: node.nodeId,
          toNodeId: to,
        }),
      );
    }
    const view = await ordered.asKnown(T2);
    if (referenceDigest === null) {
      referenceDigest = view.digest;
    } else {
      assert.equal(view.digest, referenceDigest);
    }
  }

  const temporal = await storeApi(await createStore());
  await temporal.appendNode(
    subject({
      nodeId: 'subject-temporal',
      validTime: T2,
      knowableAt: T2,
      recordedAt: T2,
    }),
  );
  assert.equal((await temporal.asKnown(T15)).nodes.length, 0);
  assert.equal((await temporal.asPublished(T15)).nodes.length, 0);
  assert.equal((await temporal.validAt(T15)).nodes.length, 0);
  assert.equal((await temporal.asKnown(T2)).nodes.length, 1);
  assert.equal((await temporal.asPublished(T2)).nodes.length, 1);
  assert.equal((await temporal.validAt(T2)).nodes.length, 1);
}

export function registerCegStoreContractTests(
  title: string,
  createStore: () => CegStorePort | Promise<CegStorePort>,
): void {
  describe(title, () => {
    it('satisfies the shared CEG store contract', async () => {
      await runCegStoreContractSuite(createStore);
    });
  });
}

export async function runCegStoreContractSmoke(store: CegStorePort, t: TestContext): Promise<void> {
  const api = await storeApi(store);
  await api.appendNode(subject({ nodeId: 'smoke-subject' }));
  const view = await api.asKnown(T2);
  assert.equal(view.nodes.length, 1);
  t.diagnostic?.(`ceg snapshot digest ${view.digest}`);
}