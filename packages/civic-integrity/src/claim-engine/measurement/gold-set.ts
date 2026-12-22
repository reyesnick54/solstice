import { commitCanonical } from '@solstice/sunrey-chain';

import { civicRecordDigest } from '../../codec/hash.ts';
import type {
  GoldSetCuratorLabel,
  GoldSetItemV1,
  GoldSetReleaseV1,
} from './types.ts';

export function labelsAgree(a: GoldSetCuratorLabel, b: GoldSetCuratorLabel): boolean {
  if (a.claimType !== b.claimType) {
    return false;
  }
  return commitCanonical(a.assertion) === commitCanonical(b.assertion);
}

export function resolvedGoldLabel(item: GoldSetItemV1): GoldSetCuratorLabel {
  if (item.adjudicatedLabel !== null) {
    return item.adjudicatedLabel;
  }
  if (!labelsAgree(item.curatorALabel, item.curatorBLabel)) {
    throw new Error(`gold item ${item.itemId} requires adjudication`);
  }
  return item.curatorALabel;
}

export function digestGoldSetItem(
  item: Omit<GoldSetItemV1, 'itemDigest' | 'schemaVersion'>,
): string {
  return civicRecordDigest('sunrey/civic/gold_set_item/v1', {
    itemId: item.itemId,
    goldSetVersion: item.goldSetVersion,
    snapshotDigest: item.snapshotDigest,
    span: item.span,
    language: item.language,
    region: item.region,
    curatorALabel: item.curatorALabel,
    curatorBLabel: item.curatorBLabel,
    adjudicatedLabel: item.adjudicatedLabel,
  });
}

export function buildGoldSetItem(
  input: Omit<GoldSetItemV1, 'itemDigest' | 'schemaVersion'>,
): GoldSetItemV1 {
  const itemDigest = digestGoldSetItem(input);
  return Object.freeze({
    schemaVersion: 'cip.gold_set_item.v1',
    ...input,
    itemDigest,
  });
}

export function digestGoldSetRelease(input: {
  readonly goldSetVersion: string;
  readonly itemDigests: readonly string[];
  readonly releasedAtUtc: string;
}): string {
  const sorted = [...input.itemDigests].sort();
  return civicRecordDigest('sunrey/civic/gold_set_release/v1', {
    goldSetVersion: input.goldSetVersion,
    itemDigests: sorted,
    releasedAtUtc: input.releasedAtUtc,
  });
}

export function buildGoldSetRelease(input: {
  readonly goldSetVersion: string;
  readonly items: readonly GoldSetItemV1[];
  readonly releasedAtUtc: string;
  readonly anchorPurpose: string;
  readonly vaultRecordHash: string | null;
}): GoldSetReleaseV1 {
  const goldSetDigest = digestGoldSetRelease({
    goldSetVersion: input.goldSetVersion,
    itemDigests: input.items.map((row) => row.itemDigest),
    releasedAtUtc: input.releasedAtUtc,
  });
  return Object.freeze({
    schemaVersion: 'cip.gold_set_release.v1',
    goldSetVersion: input.goldSetVersion,
    goldSetDigest,
    itemCount: input.items.length,
    releasedAtUtc: input.releasedAtUtc,
    anchorPurpose: input.anchorPurpose,
    vaultRecordHash: input.vaultRecordHash,
    legalReviewState: 'RESEARCH_REQUIRED',
  });
}