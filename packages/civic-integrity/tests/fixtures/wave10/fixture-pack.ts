import { createHash } from 'node:crypto';

import { asUtcInstant } from '@solstice/domain';

import type { BoardDecisionRecord } from '../../../src/measures/store-types.ts';
import { TESTIMONY_BOARD_METHOD_DIGEST_PREFIX } from '../../../src/testimony/aggregation/request.ts';
import { defineTestimonyCustodianSet } from '../../../src/testimony/custody/custodian-set.ts';
import { simulationSealTestimonyRecord } from '../../../src/testimony/simulation/records.ts';

export const WAVE10_COMMITMENT_KEY = createHash('sha256').update('wave10-fixture-commitment-key').digest();

export const WAVE10_CUSTODIAN_SET = defineTestimonyCustodianSet({
  custodianSetId: 'cip.testimony.custodian_set.wave10_fixture',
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
const SET = 'cip.testimony.custodian_set.wave10_fixture';

export function wave10FixtureRecords() {
  let n = 0;
  const seal = (input: {
    categoryCode: string;
    regionIso3166_2: string;
    witnessToken: string;
    partnerId?: string;
  }) => {
    n += 1;
    return simulationSealTestimonyRecord({
      testimonyId: `tst_wave10_${String(n).padStart(3, '0')}`,
      partnerId: input.partnerId ?? 'partner_sim_hrdoc',
      custodianSetId: SET,
      custodianSetVersion: 1,
      monthBucket: WAVE10_MONTH,
      commitmentKey: WAVE10_COMMITMENT_KEY,
      categoryCode: input.categoryCode,
      regionIso3166_2: input.regionIso3166_2,
      witnessToken: input.witnessToken,
    });
  };
  return Object.freeze([
    seal({ categoryCode: 'RIGHT_OF_REPLY', regionIso3166_2: 'US-CA', witnessToken: 'wt_a1b2c3d4e5f67890' }),
    seal({ categoryCode: 'RIGHT_OF_REPLY', regionIso3166_2: 'US-CA', witnessToken: 'wt_b2c3d4e5f6789012' }),
    seal({
      categoryCode: 'PROCEDURAL',
      regionIso3166_2: 'CA-ON',
      witnessToken: 'wt_c3d4e5f678901234',
      partnerId: 'partner_sim_boreal',
    }),
  ]);
}