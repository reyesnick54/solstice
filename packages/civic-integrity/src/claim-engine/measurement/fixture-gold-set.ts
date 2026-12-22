import { asUtcInstant } from '@solstice/domain';

import { buildGoldSetItem, buildGoldSetRelease } from './gold-set.ts';
import { buildCalibrationSplitManifest } from './split.ts';
import type { CalibrationSetManifest, CalibrationSetPort } from './ports.ts';
import type { GoldSetItemV1 } from './types.ts';

export const P53_FIXTURE_GOLD_SET_VERSION = 'skyrey.claim_engine.gold_set.testnet.v1' as const;
export const P53_FIXTURE_CALIBRATION_SET_ID = 'skyrey.claim_engine.calibration.testnet.v1' as const;

const RELEASED_AT = asUtcInstant('2026-06-01T00:00:00.000Z');

function fixtureItem(input: {
  readonly itemId: string;
  readonly snapshotDigest: string;
  readonly offset: number;
  readonly length: number;
  readonly contentSha256: string;
  readonly language: string;
  readonly region: string;
  readonly claimType: 'FACT' | 'VIEW' | 'COMMITMENT' | 'OBLIGATION';
  readonly assertionKey: string;
  readonly assertionValue: string;
  readonly curatorBClaimType?: 'FACT' | 'VIEW' | 'COMMITMENT' | 'OBLIGATION';
  readonly adjudicated?: boolean;
}): GoldSetItemV1 {
  const assertion = Object.freeze({ [input.assertionKey]: input.assertionValue });
  const baseLabel = Object.freeze({
    curatorId: 'curator-alpha-fixture',
    claimType: input.claimType,
    assertion,
  });
  const curatorBClaimType = input.curatorBClaimType ?? input.claimType;
  const curatorBLabel = Object.freeze({
    curatorId: 'curator-beta-fixture',
    claimType: curatorBClaimType,
    assertion:
      curatorBClaimType === input.claimType
        ? assertion
        : Object.freeze({ [input.assertionKey]: 'disagreed' }),
  });
  const adjudicatedLabel =
    input.adjudicated === true
      ? Object.freeze({
          curatorId: 'curator-adjudicator-fixture',
          claimType: input.claimType,
          assertion,
        })
      : null;
  return buildGoldSetItem({
    itemId: input.itemId,
    goldSetVersion: P53_FIXTURE_GOLD_SET_VERSION,
    snapshotDigest: input.snapshotDigest,
    span: Object.freeze({
      offset: String(input.offset),
      length: String(input.length),
      contentSha256: input.contentSha256,
    }),
    language: input.language,
    region: input.region,
    curatorALabel: baseLabel,
    curatorBLabel,
    adjudicatedLabel,
  });
}

/** Stratified synthetic gold set (Wave 4 snapshot digests are fictional labels). */
export function buildP53FixtureGoldSetItems(): readonly GoldSetItemV1[] {
  const snap = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  return Object.freeze([
    fixtureItem({
      itemId: 'gold.alpina.budget.fact.en',
      snapshotDigest: snap,
      offset: 10,
      length: 42,
      contentSha256: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      language: 'en',
      region: 'alpina',
      claimType: 'FACT',
      assertionKey: 'metric',
      assertionValue: 'revenue-total',
    }),
    fixtureItem({
      itemId: 'gold.alpina.view.fr',
      snapshotDigest: snap,
      offset: 64,
      length: 28,
      contentSha256: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
      language: 'fr',
      region: 'alpina',
      claimType: 'VIEW',
      assertionKey: 'stance',
      assertionValue: 'fiscal-prudence',
    }),
    fixtureItem({
      itemId: 'gold.borealis.commitment.en',
      snapshotDigest: snap,
      offset: 120,
      length: 56,
      contentSha256: 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
      language: 'en',
      region: 'borealis',
      claimType: 'COMMITMENT',
      assertionKey: 'target',
      assertionValue: 'emission-cap',
    }),
    fixtureItem({
      itemId: 'gold.coralense.fact.es',
      snapshotDigest: snap,
      offset: 200,
      length: 36,
      contentSha256: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
      language: 'es',
      region: 'coralense',
      claimType: 'FACT',
      assertionKey: 'statistic',
      assertionValue: 'unemployment-rate',
    }),
    fixtureItem({
      itemId: 'gold.coralense.view.es',
      snapshotDigest: snap,
      offset: 240,
      length: 30,
      contentSha256: 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
      language: 'es',
      region: 'coralense',
      claimType: 'VIEW',
      assertionKey: 'stance',
      assertionValue: 'growth-priority',
    }),
    fixtureItem({
      itemId: 'gold.borealis.disputed.fact.en',
      snapshotDigest: snap,
      offset: 300,
      length: 40,
      contentSha256: '1111111111111111111111111111111111111111111111111111111111111111',
      language: 'en',
      region: 'borealis',
      claimType: 'FACT',
      assertionKey: 'amount',
      assertionValue: 'line-42',
      curatorBClaimType: 'VIEW',
      adjudicated: true,
    }),
    fixtureItem({
      itemId: 'gold.alpina.obligation.en',
      snapshotDigest: snap,
      offset: 360,
      length: 24,
      contentSha256: '2222222222222222222222222222222222222222222222222222222222222222',
      language: 'en',
      region: 'alpina',
      claimType: 'OBLIGATION',
      assertionKey: 'duty',
      assertionValue: 'publish-audit',
    }),
    fixtureItem({
      itemId: 'gold.coralense.fact.en',
      snapshotDigest: snap,
      offset: 400,
      length: 38,
      contentSha256: '3333333333333333333333333333333333333333333333333333333333333333',
      language: 'en',
      region: 'coralense',
      claimType: 'FACT',
      assertionKey: 'series',
      assertionValue: 'cpi-index',
    }),
  ]);
}

export function buildP53FixtureCalibrationSetManifest(): CalibrationSetManifest {
  const items = buildP53FixtureGoldSetItems();
  const release = buildGoldSetRelease({
    goldSetVersion: P53_FIXTURE_GOLD_SET_VERSION,
    items,
    releasedAtUtc: RELEASED_AT as string,
    anchorPurpose: `cip.gold_set.anchor:${P53_FIXTURE_GOLD_SET_VERSION}`,
    vaultRecordHash: null,
  });
  const splitManifest = buildCalibrationSplitManifest({
    goldSetVersion: P53_FIXTURE_GOLD_SET_VERSION,
    goldSetDigest: release.goldSetDigest,
    items,
  });
  return Object.freeze({
    calibrationSetId: P53_FIXTURE_CALIBRATION_SET_ID,
    goldSetVersion: P53_FIXTURE_GOLD_SET_VERSION,
    goldSetDigest: release.goldSetDigest,
    splitManifest,
    items,
  });
}

export class GoldSetCalibrationSetPort implements CalibrationSetPort {
  loadCalibrationSet(calibrationSetId: string): CalibrationSetManifest {
    if (calibrationSetId !== P53_FIXTURE_CALIBRATION_SET_ID) {
      throw new Error(`unknown calibration set ${calibrationSetId}`);
    }
    return buildP53FixtureCalibrationSetManifest();
  }
}