import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

import {
  CIVIC_EVENT_CHANNELS,
  CivicEventLog,
  civicEventReplayNeedsStreamScope,
  formatCivicEventsSse,
  parseCivicEventChannels,
  resolveCivicEventResume,
} from '../src/api/events/index.ts';
import { buildSimulationCivicEventLog } from '../src/integrity-read/index.ts';
import { digestCipApiEnvelope } from '../src/api/envelope.ts';
import { assertI3Clean } from '../src/api/i3-scan.ts';

const ROOT = join(import.meta.dirname, '../../..');
const require = createRequire(import.meta.url);
const { checkAsyncApiSpec } = require('../../../scripts/check-api-specs.mjs') as {
  checkAsyncApiSpec: (rel: string, text: string, root: string) => string[];
};
const ASYNCAPI_REL = 'api/sunrey-civic-events-v1.asyncapi.yaml';
const ASYNCAPI = readFileSync(join(ROOT, ASYNCAPI_REL), 'utf8');

function specChannels(text: string): string[] {
  const block = /^channels:\n([\s\S]*?)^\S/m.exec(text)?.[1] ?? '';
  return [...block.matchAll(/^  ([A-Za-z0-9_]+):\s*$/gm)].map((m) => m[1]!);
}

describe('P9.7 AsyncAPI civic event streams', async () => {
  const log = await buildSimulationCivicEventLog();
  const all = log.replay();

  it('every spec channel is emitted by the fixture run and every emitted channel is in the spec', () => {
    const emitted = new Set(all.map((e) => e.data.channel));
    const spec = specChannels(ASYNCAPI);
    assert.deepEqual([...spec].sort(), [...CIVIC_EVENT_CHANNELS].sort());
    for (const channel of spec) {
      assert.ok(emitted.has(channel as never), `not emitted: ${channel}`);
    }
    for (const channel of emitted) {
      assert.ok(spec.includes(channel), `emitted but not specified: ${channel}`);
    }
  });

  it('resume from a sequence yields exactly the missed events in order', () => {
    const from = 7n;
    const resumed = log.replay({ fromSequence: from });
    assert.deepEqual(
      resumed.map((e) => e.data.sequence),
      all.filter((e) => BigInt(e.data.sequence) > from).map((e) => e.data.sequence),
    );
    assert.equal(resolveCivicEventResume({ lastEventId: '7', fromSequence: '2' }), 7n);
    assert.equal(resolveCivicEventResume({ fromSequence: 'x' }), 'INVALID');
  });

  it('envelope digests recompute from the canonical event body', () => {
    for (const event of all) {
      const { envelopeDigest, ...rest } = event;
      assert.equal(digestCipApiEnvelope({ ...rest, envelopeDigest: '' }), envelopeDigest);
      assert.equal(event.schema, 'cip.api_envelope.v1');
    }
  });

  it('the score-blind channel flag mirrors the measures publication flag', async () => {
    const { PUBLICATION_ENABLED } = await import('../src/measures/board/types.ts');
    const { CIVIC_EVENT_MEASURE_CHANNELS_ENABLED } = await import('../src/api/events/civic-event-stream.ts');
    assert.equal(CIVIC_EVENT_MEASURE_CHANNELS_ENABLED, PUBLICATION_ENABLED);
  });

  it('no measure-result event exists while PUBLICATION_ENABLED is false', () => {
    assert.equal(all.some((e) => /measureResult/i.test(e.data.channel)), false);
    const fresh = new CivicEventLog({ dataState: 'SIMULATION_FIXTURE', networkState: 'simulation' });
    assert.throws(() =>
      fresh.append({ channel: 'measureResultPublished' as never, recordedAtUtc: '2026-06-01T00:00:00.000Z', payload: {} }),
    );
  });

  it('epoch counts come from the DP release path, and no event carries verifier-level data', () => {
    const closed = all.find((e) => e.data.channel === 'verificationEpochClosed')!;
    assert.ok(typeof closed.data.payload.dpReleaseDigest === 'string');
    assert.notEqual(closed.data.payload.revealedBallots, '37');
    for (const event of all) {
      assertI3Clean(event);
    }
    const fresh = new CivicEventLog({ dataState: 'SIMULATION_FIXTURE', networkState: 'simulation' });
    assert.throws(() =>
      fresh.append({
        channel: 'verificationEpochClosed',
        recordedAtUtc: '2026-06-01T00:00:00.000Z',
        payload: { epochId: 'e', epochPseudonym: 'psi.1', nullifier: 'n' },
      }),
    );
  });

  it('SkyRey events carry the test-coin label; SSE frames use the sequence as id', () => {
    for (const event of all.filter((e) => e.data.channel.startsWith('skyrey'))) {
      assert.ok(event.labels.includes('NON_PRODUCTION_TEST_COINS'));
    }
    const sse = formatCivicEventsSse(all.slice(0, 2));
    assert.match(sse, /^id: 1\nevent: \w+\ndata: \{/);
    assert.equal(parseCivicEventChannels('civicClaimProposed,nope'), 'INVALID');
    assert.equal(civicEventReplayNeedsStreamScope(log, 0n), false);
  });

  it('the check:api AsyncAPI extension passes the spec and fails a broken fixture', () => {
    assert.deepEqual(checkAsyncApiSpec(ASYNCAPI_REL, ASYNCAPI, ROOT), []);
    const broken = ASYNCAPI.replace("          - $ref: './components/cip-envelope-v1.schema.json'", '          - type: object');
    assert.ok(checkAsyncApiSpec(ASYNCAPI_REL, broken, ROOT).some((f) => /must reference CIP envelope/.test(f)));
  });
});
