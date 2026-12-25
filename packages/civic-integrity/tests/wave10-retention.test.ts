import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { shamirSplitGf256, unwrapSecurity } from '@solstice/security';

import {
  countEligibleTestimoniesForCell,
  InMemorySealedPackageStore,
  scheduleTestimonyDeletions,
  sealRetentionHold,
  sealShareDestructionAttestation,
  signWithdrawalRequest,
  SKYREY_TESTIMONY_PARAMS_SIMULATION_V1,
  tryCompleteTestimonyDeletion,
  verifyWithdrawalRequest,
  baseRetentionExpiresUtc,
  combineRemainingShares,
  testimonyKeyRecoverable,
} from '../src/testimony/index.ts';

const PARAMS = SKYREY_TESTIMONY_PARAMS_SIMULATION_V1;
const t = (iso: string) => asUtcInstant(iso);

const PARTNER_A = 'partner.civic.fixture.a';
const PARTNER_B = 'partner.civic.fixture.b';
const PARTNER_KEY_A = Buffer.alloc(32, 0x0a);
const PARTNER_KEY_B = Buffer.alloc(32, 0x0b);

const registry = {
  hmacKeyForPartner: (id: string) => {
    if (id === PARTNER_A) return PARTNER_KEY_A;
    if (id === PARTNER_B) return PARTNER_KEY_B;
    return null;
  },
};

describe('P10.8 testimony retention and deletion', () => {
  const testimonyId = 'ttm.fixture.001';
  const commitmentDigest = 'ab'.repeat(32);
  const monthBucket = '2015-06' as const;

  function attestation(custodianId: string, shareIndex: number, at: string) {
    return sealShareDestructionAttestation({
      commitmentDigest,
      testimonyId,
      custodianId,
      shareIndex,
      destroyedAtUtc: t(at),
    });
  }

  it('ignores duplicate destruction attestations for the same share index', () => {
    const store = new InMemorySealedPackageStore();
    store.put({
      testimonyId,
      commitmentDigest,
      partnerId: PARTNER_A,
      monthBucket,
      sealed: {
        schemaVersion: 'security.aead_hmac_commitment.v1',
        iv: '',
        authTag: '',
        ciphertext: '',
        keyCommitmentHex: '00'.repeat(64),
      },
    });
    const duplicateTriple = [1, 1, 1].map((shareIndex) =>
      attestation(`custodian-${shareIndex}`, shareIndex, '2025-01-01T00:00:00.000Z'),
    );
    const outcome = tryCompleteTestimonyDeletion({
      testimonyId,
      commitmentDigest,
      reason: 'RETENTION_EXPIRED',
      completedAtUtc: t('2025-01-02T00:00:00.000Z'),
      attestations: duplicateTriple,
      params: PARAMS,
      store,
      existingTombstones: [],
    });
    assert.equal(outcome.completed, false);
    assert.ok(store.getByTestimonyId(testimonyId));
  });

  it('requires three destruction attestations before deletion completes and key is unrecoverable', () => {
    const secret = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
    let counter = 0;
    const split = unwrapSecurity(
      shamirSplitGf256({
        secret,
        threshold: PARAMS.thresholdShares,
        shareCount: PARAMS.totalShares,
        randomCoefficient: (n) =>
          Uint8Array.from({ length: n }, () => {
            counter += 1;
            return (counter * 31 + 17) & 0xff;
          }),
      }),
    );
    const sharesByIndex = new Map(split.map((s) => [s.shareIndex, s.shareBytes]));
    const destroyed = new Set<number>();
    let attestations = [] as ReturnType<typeof attestation>[];
    const store = new InMemorySealedPackageStore();
    store.put({
      testimonyId,
      commitmentDigest,
      partnerId: PARTNER_A,
      monthBucket,
      sealed: {
        schemaVersion: 'security.aead_hmac_commitment.v1',
        iv: '',
        authTag: '',
        ciphertext: '',
        keyCommitmentHex: '00'.repeat(64),
      },
    });

    for (const shareIndex of [1, 2]) {
      destroyed.add(shareIndex);
      attestations = [...attestations, attestation(`custodian-${shareIndex}`, shareIndex, '2025-01-01T00:00:00.000Z')];
      const incomplete = tryCompleteTestimonyDeletion({
        testimonyId,
        commitmentDigest,
        reason: 'WITNESS_WITHDRAWAL',
        completedAtUtc: t('2025-01-02T00:00:00.000Z'),
        attestations,
        params: PARAMS,
        store,
        existingTombstones: [],
      });
      assert.equal(incomplete.completed, false);
      assert.ok(store.getByTestimonyId(testimonyId));
      assert.ok(
        testimonyKeyRecoverable({
          thresholdShares: PARAMS.thresholdShares,
          destroyedShareIndexes: destroyed,
          totalShares: PARAMS.totalShares,
        }),
      );
      const key = combineRemainingShares({
        thresholdShares: PARAMS.thresholdShares,
        totalShares: PARAMS.totalShares,
        sharesByIndex,
        destroyedShareIndexes: destroyed,
      });
      assert.ok(key);
    }

    destroyed.add(3);
    attestations = [...attestations, attestation('custodian-3', 3, '2025-01-03T00:00:00.000Z')];
    const complete = tryCompleteTestimonyDeletion({
      testimonyId,
      commitmentDigest,
      reason: 'WITNESS_WITHDRAWAL',
      completedAtUtc: t('2025-01-04T00:00:00.000Z'),
      attestations,
      params: PARAMS,
      store,
      existingTombstones: [],
    });
    assert.equal(complete.completed, true);
    assert.equal(complete.tombstone.attestationDigests.length, 3);
    assert.equal(store.getByTestimonyId(testimonyId), null);
    assert.equal(
      testimonyKeyRecoverable({
        thresholdShares: PARAMS.thresholdShares,
        destroyedShareIndexes: destroyed,
        totalShares: PARAMS.totalShares,
      }),
      false,
    );
    const key = combineRemainingShares({
      thresholdShares: PARAMS.thresholdShares,
      totalShares: PARAMS.totalShares,
      sharesByIndex,
      destroyedShareIndexes: destroyed,
    });
    assert.equal(key, null);
  });

  it('lists retention expiry on the correct date and not a day earlier', () => {
    const expires = baseRetentionExpiresUtc({ monthBucket, params: PARAMS });
    assert.equal(expires, '2025-06-30T23:59:59.999Z');
    const record = {
      testimonyId,
      commitmentDigest,
      partnerId: PARTNER_A,
      monthBucket,
      holds: [],
    };
    const dayBefore = scheduleTestimonyDeletions({
      asOfUtc: t('2025-06-30T23:59:59.998Z'),
      params: PARAMS,
      records: [record],
      withdrawals: [],
      tombstones: [],
      attestations: [],
      custodianIdsByTestimony: new Map(),
      registry,
    });
    assert.equal(dayBefore.due.length, 0);
    const onExpiry = scheduleTestimonyDeletions({
      asOfUtc: t('2025-06-30T23:59:59.999Z'),
      params: PARAMS,
      records: [record],
      withdrawals: [],
      tombstones: [],
      attestations: [],
      custodianIdsByTestimony: new Map(),
      registry,
    });
    assert.equal(onExpiry.due.length, 1);
    assert.equal(onExpiry.due[0]!.reason, 'RETENTION_EXPIRED');
  });

  it('refuses withdrawal from wrong partner or bad signature and excludes valid withdrawal from aggregation', () => {
    const badPartner = signWithdrawalRequest({
      testimonyId,
      partnerId: PARTNER_B,
      requestedAtUtc: t('2025-03-01T00:00:00.000Z'),
      partnerHmacKey: PARTNER_KEY_B,
    });
    const wrongPartner = verifyWithdrawalRequest({
      request: badPartner,
      expectedPartnerId: PARTNER_A,
      registry,
    });
    assert.equal(wrongPartner.ok, false);
    assert.equal(wrongPartner.ok ? '' : wrongPartner.code, 'PARTNER_MISMATCH');

    const good = signWithdrawalRequest({
      testimonyId,
      partnerId: PARTNER_A,
      requestedAtUtc: t('2025-03-01T00:00:00.000Z'),
      partnerHmacKey: PARTNER_KEY_A,
    });
    const tampered = { ...good, signatureHex: '00'.repeat(64) };
    const badSig = verifyWithdrawalRequest({
      request: tampered,
      expectedPartnerId: PARTNER_A,
      registry,
    });
    assert.equal(badSig.ok, false);

    const ids = [testimonyId, 'ttm.other'];
    const partners = new Map([
      [testimonyId, PARTNER_A],
      ['ttm.other', PARTNER_A],
    ]);
    const before = countEligibleTestimoniesForCell({
      testimonyIds: ids,
      partnerIdByTestimony: partners,
      runStartsAtUtc: t('2025-02-01T00:00:00.000Z'),
      tombstones: [],
      withdrawals: [],
      registry,
    });
    assert.equal(before, 2n);
    const after = countEligibleTestimoniesForCell({
      testimonyIds: ids,
      partnerIdByTestimony: partners,
      runStartsAtUtc: t('2025-03-02T00:00:00.000Z'),
      tombstones: [],
      withdrawals: [good],
      registry,
    });
    assert.equal(after, 1n);
  });

  it('extends retention with a hold but does not delay witness withdrawal scheduling', () => {
    const hold = sealRetentionHold({
      testimonyId,
      partnerId: PARTNER_A,
      holdUntilUtc: t('2026-12-31T23:59:59.999Z'),
      requestedAtUtc: t('2025-01-01T00:00:00.000Z'),
    });
    const record = {
      testimonyId,
      commitmentDigest,
      partnerId: PARTNER_A,
      monthBucket,
      holds: [hold],
    };
    const stillNotDue = scheduleTestimonyDeletions({
      asOfUtc: t('2025-12-31T23:59:59.999Z'),
      params: PARAMS,
      records: [record],
      withdrawals: [],
      tombstones: [],
      attestations: [],
      custodianIdsByTestimony: new Map(),
      registry,
    });
    assert.equal(stillNotDue.due.length, 0);

    const withdrawal = signWithdrawalRequest({
      testimonyId,
      partnerId: PARTNER_A,
      requestedAtUtc: t('2025-04-01T00:00:00.000Z'),
      partnerHmacKey: PARTNER_KEY_A,
    });
    const withdrawalDue = scheduleTestimonyDeletions({
      asOfUtc: t('2025-05-02T00:00:00.000Z'),
      params: PARAMS,
      records: [record],
      withdrawals: [withdrawal],
      tombstones: [],
      attestations: [],
      custodianIdsByTestimony: new Map([[testimonyId, ['c1', 'c2']]]),
      registry,
    });
    assert.ok(withdrawalDue.due.some((d) => d.reason === 'WITNESS_WITHDRAWAL'));
  });

  it('scheduler replay matches historical asOf', () => {
    const record = {
      testimonyId,
      commitmentDigest,
      partnerId: PARTNER_A,
      monthBucket,
      holds: [],
    };
    const anchor = t('2025-06-30T23:59:59.999Z');
    const replayPast = scheduleTestimonyDeletions({
      asOfUtc: t('2020-01-01T00:00:00.000Z'),
      params: PARAMS,
      records: [record],
      withdrawals: [],
      tombstones: [],
      attestations: [],
      custodianIdsByTestimony: new Map(),
      registry,
    });
    const replayFuture = scheduleTestimonyDeletions({
      asOfUtc: anchor,
      params: PARAMS,
      records: [record],
      withdrawals: [],
      tombstones: [],
      attestations: [],
      custodianIdsByTestimony: new Map(),
      registry,
    });
    const replayFuture2 = scheduleTestimonyDeletions({
      asOfUtc: anchor,
      params: PARAMS,
      records: [record],
      withdrawals: [],
      tombstones: [],
      attestations: [],
      custodianIdsByTestimony: new Map(),
      registry,
    });
    assert.equal(replayPast.due.length, 0);
    assert.deepEqual(
      replayFuture.due.map((d) => d.testimonyId),
      replayFuture2.due.map((d) => d.testimonyId),
    );
  });
});