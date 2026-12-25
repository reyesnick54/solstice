import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { SkyReyDpBudgetLedger } from '../src/privacy/dp-budget.ts';
import {
  countEligibleTestimoniesForCell,
  releaseTestimonyAggregateCount,
  signWithdrawalRequest,
  SKYREY_TESTIMONY_PARAMS_SIMULATION_V1,
} from '../src/testimony/index.ts';

const PARAMS = { ...SKYREY_TESTIMONY_PARAMS_SIMULATION_V1, aggregateSuppressionK: 2 };
const t = (iso: string) => asUtcInstant(iso);

describe('P10.7 testimony DP aggregate release', () => {
  const registry = {
    hmacKeyForPartner: (id: string) => (id === 'partner.a' ? Buffer.alloc(32, 1) : null),
  };

  it('suppresses below k and releases noisy count for eligible testimonies only', () => {
    const ids = ['t1', 't2', 't3'];
    const partners = new Map(ids.map((id) => [id, 'partner.a']));
    const withdrawal = signWithdrawalRequest({
      testimonyId: 't2',
      partnerId: 'partner.a',
      requestedAtUtc: t('2025-01-15T00:00:00.000Z'),
      partnerHmacKey: Buffer.alloc(32, 1),
    });
    const runAt = t('2025-02-01T00:00:00.000Z');
    const eligible = countEligibleTestimoniesForCell({
      testimonyIds: ids,
      partnerIdByTestimony: partners,
      runStartsAtUtc: runAt,
      tombstones: [],
      withdrawals: [withdrawal],
      registry,
    });
    assert.equal(eligible, 2n);

    const ledger = new SkyReyDpBudgetLedger();
    const seed = new Uint8Array(32).fill(0x5a);
    const release = releaseTestimonyAggregateCount({
      params: PARAMS,
      ledger,
      cellKey: 'region:US-CA',
      releaseId: 'rel-1',
      testimonyIds: ids,
      partnerIdByTestimony: partners,
      runStartsAtUtc: runAt,
      tombstones: [],
      withdrawals: [withdrawal],
      registry,
      epsilon: { num: 1n, den: 4n },
      epochSeed: seed,
    });
    assert.equal(release.trueCount, '2');
    assert.equal(release.suppressed, false);
    assert.ok(release.dpReleaseDigest.length > 0);

    const ledgerSmall = new SkyReyDpBudgetLedger();
    const onlyOne = releaseTestimonyAggregateCount({
      params: PARAMS,
      ledger: ledgerSmall,
      cellKey: 'region:US-CA',
      releaseId: 'rel-2',
      testimonyIds: ['solo'],
      partnerIdByTestimony: new Map([['solo', 'partner.a']]),
      runStartsAtUtc: runAt,
      tombstones: [],
      withdrawals: [],
      registry,
      epsilon: { num: 1n, den: 4n },
      epochSeed: seed,
    });
    assert.equal(onlyOne.suppressed, true);
  });
});