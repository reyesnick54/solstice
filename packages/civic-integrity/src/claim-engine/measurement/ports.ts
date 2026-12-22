import type { CalibrationSplitManifestV1, GoldSetItemV1 } from './types.ts';

export type CalibrationSetManifest = Readonly<{
  readonly calibrationSetId: string;
  readonly goldSetVersion: string;
  readonly goldSetDigest: string;
  readonly splitManifest: CalibrationSplitManifestV1;
  readonly items: readonly GoldSetItemV1[];
}>;

/** Loads calibration-only gold items for threshold fitting (never evaluation rows). */
export type CalibrationSetPort = {
  loadCalibrationSet(calibrationSetId: string): CalibrationSetManifest;
};

export function calibrationItemsFromManifest(manifest: CalibrationSetManifest): readonly GoldSetItemV1[] {
  const calibrationIds = new Set(manifest.splitManifest.calibrationItemIds);
  return Object.freeze(manifest.items.filter((item) => calibrationIds.has(item.itemId)));
}

export function evaluationItemsFromManifest(manifest: CalibrationSetManifest): readonly GoldSetItemV1[] {
  const evaluationIds = new Set(manifest.splitManifest.evaluationItemIds);
  return Object.freeze(manifest.items.filter((item) => evaluationIds.has(item.itemId)));
}