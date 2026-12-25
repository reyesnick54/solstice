import { asUtcInstant } from '@solstice/domain';
import { shamirCombine, shamirSplit } from '@solstice/security';

import type { BoardDecisionRecord } from '../../../src/measures/store-types.ts';
import { TESTIMONY_BOARD_METHOD_DIGEST_PREFIX } from '../../../src/testimony/aggregation/request.ts';
import { defineTestimonyCustodianSet } from '../../../src/testimony/custody/custodian-set.ts';
import { partnerSealTestimony } from '../../../src/testimony/partner/seal.ts';

export const WAVE10_COMMITMENT_SALT = 'wave10-fixture-commitment-salt' as const;

export const WAVE10_CUSTODIAN_SET = defineTestimonyCustodianSet({
  custodianSetId: 'custodians.v1.wave10-fixture',
  version: 1,
  threshold: 3,
  members: Object.freeze([
    { custodianId: 'custodian.us.a', jurisdictionIso3166_1_alpha2: 'US', shareIndex: 1 },
    { custodianId: 'custodian.ca.b', jurisdictionIso3166_1_alpha2: 'CA', shareIndex: 2 },
    { custodianId: 'custodian.gb.c', jurisdictionIso3166_1_alpha2: 'GB', shareIndex: 3 },
    { custodianId: 'custodian.de.d', jurisdictionIso3166_1_alpha2: 'DE', shareIndex: 4 },
    { custodianId: 'custodian.fr.e', jurisdictionIso3166_1_alpha2: 'FR', shareIndex: 5 },
  ]),
});

const T_BOARD = asUtcInstant('2026-07-01T00:00:00.000Z');

export const WAVE10_BOARD_DECISION: BoardDecisionRecord = Object.freeze({
  decisionId: 'board.decision.wave10.testimony.aggregation',
  lensVersion: 'cip.lens.na',
  methodDigest: `${TESTIMONY_BOARD_METHOD_DIGEST_PREFIX}:fixture`,
  approvingMemberIds: Object.freeze(['member.a', 'member.b', 'member.c']),
  recusalMemberIds: Object.freeze([]),
  dissentNotes: Object.freeze([]),
  limitations: Object.freeze(['simulation only']),
  legalReviewState: 'RESEARCH_REQUIRED',
  validTime: T_BOARD,
  knowableAt: T_BOARD,
  recordedAt: T_BOARD,
});

export const WAVE10_MONTH = '2026-06' as const;

export function wave10FixtureRecords() {
  return Object.freeze([
    partnerSealTestimony({
      partnerId: 'partner.alpina',
      commitmentSalt: WAVE10_COMMITMENT_SALT,
      body: {
        categoryCode: 'RIGHT_OF_REPLY',
        regionIso3166_2: 'US-CA',
        monthBucket: WAVE10_MONTH,
        witnessToken: 'wt_a1b2c3d4e5f67890',
      },
    }),
    partnerSealTestimony({
      partnerId: 'partner.alpina',
      commitmentSalt: WAVE10_COMMITMENT_SALT,
      body: {
        categoryCode: 'RIGHT_OF_REPLY',
        regionIso3166_2: 'US-CA',
        monthBucket: WAVE10_MONTH,
        witnessToken: 'wt_b2c3d4e5f6789012',
      },
    }),
    partnerSealTestimony({
      partnerId: 'partner.boreal',
      commitmentSalt: WAVE10_COMMITMENT_SALT,
      body: {
        categoryCode: 'PROCEDURAL',
        regionIso3166_2: 'CA-ON',
        monthBucket: WAVE10_MONTH,
        witnessToken: 'wt_c3d4e5f678901234',
      },
    }),
  ]);
}

/** Deterministic Shamir fixture RNG for ceremony tests. */
export function wave10DeterministicShamirRandom(seed: number): (index: number) => number {
  let state = seed & 0xff;
  return () => {
    state = (state * 43 + 17) & 0xff;
    return state === 0 ? 1 : state;
  };
}

export function wave10SplitDataKey(dataKey: Buffer): ReturnType<typeof shamirSplit> {
  const secret = Uint8Array.from(dataKey);
  let i = 0;
  const rnd = wave10DeterministicShamirRandom(0x10);
  return shamirSplit(secret, {
    threshold: 3,
    shareCount: 5,
    randomByte: () => rnd(i++),
  });
}

export function wave10CombineShares(shares: ReturnType<typeof shamirSplit>): Buffer {
  return Buffer.from(shamirCombine(shares.slice(0, 3)));
}