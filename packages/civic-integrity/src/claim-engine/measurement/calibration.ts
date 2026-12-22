/**
 * Claim-engine calibration data (P5.3).
 * Calibration rows come only from {@link CalibrationSetPort} — never ad-hoc fixture lists.
 */

import {
  calibrationItemsFromManifest,
  evaluationItemsFromManifest,
  type CalibrationSetPort,
} from './ports.ts';
import type { GoldSetItemV1 } from './types.ts';
import { P53_FIXTURE_CALIBRATION_SET_ID } from './fixture-gold-set.ts';

export function loadEngineCalibrationItems(port: CalibrationSetPort): readonly GoldSetItemV1[] {
  const manifest = port.loadCalibrationSet(P53_FIXTURE_CALIBRATION_SET_ID);
  return calibrationItemsFromManifest(manifest);
}

export function loadEngineEvaluationItems(port: CalibrationSetPort): readonly GoldSetItemV1[] {
  const manifest = port.loadCalibrationSet(P53_FIXTURE_CALIBRATION_SET_ID);
  return evaluationItemsFromManifest(manifest);
}