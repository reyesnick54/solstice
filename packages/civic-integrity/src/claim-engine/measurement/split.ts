import { createHash } from 'node:crypto';

import { civicRecordDigest } from '../../codec/hash.ts';
import type { GoldSetItemV1 } from './types.ts';
import {
  CALIBRATION_BUCKET_FRACTION_PPM,
  CALIBRATION_SPLIT_DOMAIN,
  type CalibrationSplitBucket,
  type CalibrationSplitManifestV1,
} from './types.ts';

const SPLIT_MODULUS = 1_000_000n;

function splitDrawPpm(itemId: string, goldSetVersion: string): bigint {
  const payload = Buffer.concat([
    Buffer.from(CALIBRATION_SPLIT_DOMAIN, 'utf8'),
    Buffer.from([0]),
    Buffer.from(goldSetVersion, 'utf8'),
    Buffer.from([0]),
    Buffer.from(itemId, 'utf8'),
  ]);
  const hex = createHash('sha256').update(payload).digest('hex');
  return BigInt(`0x${hex.slice(0, 12)}`) % SPLIT_MODULUS;
}

export function calibrationSplitBucket(
  itemId: string,
  goldSetVersion: string,
): CalibrationSplitBucket {
  const draw = splitDrawPpm(itemId, goldSetVersion);
  return draw < CALIBRATION_BUCKET_FRACTION_PPM ? 'CALIBRATION' : 'EVALUATION';
}

export function buildCalibrationSplitManifest(input: {
  readonly goldSetVersion: string;
  readonly goldSetDigest: string;
  readonly items: readonly GoldSetItemV1[];
}): CalibrationSplitManifestV1 {
  const calibrationItemIds: string[] = [];
  const evaluationItemIds: string[] = [];
  for (const item of input.items) {
    const bucket = calibrationSplitBucket(item.itemId, input.goldSetVersion);
    if (bucket === 'CALIBRATION') {
      calibrationItemIds.push(item.itemId);
    } else {
      evaluationItemIds.push(item.itemId);
    }
  }
  calibrationItemIds.sort();
  evaluationItemIds.sort();
  const manifestDigest = civicRecordDigest('sunrey/civic/calibration_split_manifest/v1', {
    goldSetVersion: input.goldSetVersion,
    goldSetDigest: input.goldSetDigest,
    splitDomain: CALIBRATION_SPLIT_DOMAIN,
    calibrationFractionPpm: CALIBRATION_BUCKET_FRACTION_PPM.toString(),
    calibrationItemIds,
    evaluationItemIds,
  });
  return Object.freeze({
    schemaVersion: 'cip.calibration_split_manifest.v1',
    goldSetVersion: input.goldSetVersion,
    goldSetDigest: input.goldSetDigest,
    splitDomain: CALIBRATION_SPLIT_DOMAIN,
    calibrationFractionPpm: CALIBRATION_BUCKET_FRACTION_PPM.toString(),
    calibrationItemIds: Object.freeze(calibrationItemIds),
    evaluationItemIds: Object.freeze(evaluationItemIds),
    manifestDigest,
  });
}

export function assertSplitNeverLeaksCalibrationToEvaluation(manifest: CalibrationSplitManifestV1): void {
  const calibration = new Set(manifest.calibrationItemIds);
  for (const itemId of manifest.evaluationItemIds) {
    if (calibration.has(itemId)) {
      throw new Error(`split leak: ${itemId} appears in calibration and evaluation`);
    }
  }
}