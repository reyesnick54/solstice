import type { UtcInstant } from '@solstice/domain';

import { canonicalizeCegUtcInstant, requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import {
  SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
  verificationEpochWindowSchedule,
} from '../verification/params.ts';

const MS_PER_DAY = 86_400_000;

/** Deterministic simulation epoch anchor (Monday 00:00:00.000Z weeks). */
const EPOCH_ZERO_MS = Date.parse('2026-01-05T00:00:00.000Z');

function floorDiv(a: number, b: number): number {
  return Math.floor(a / b);
}

export function verificationEpochIdForInstant(filedAtUtc: UtcInstant): string {
  const instant = requireCanonicalCegUtcInstant(filedAtUtc);
  const ms = Date.parse(instant);
  const epochDays = SKYREY_VERIFICATION_PARAMS_TESTNET_V1.epochDays;
  const dayIndex = floorDiv(ms - EPOCH_ZERO_MS, MS_PER_DAY);
  const epochIndex = floorDiv(dayIndex, epochDays);
  const epochStartMs = EPOCH_ZERO_MS + epochIndex * epochDays * MS_PER_DAY;
  const epochStartUtc = canonicalizeCegUtcInstant(new Date(epochStartMs).toISOString());
  const schedule = verificationEpochWindowSchedule(`cip.epoch.${epochIndex}`, epochStartUtc);
  return schedule.epochId;
}

export function considerationEpochForFiling(filedAtUtc: UtcInstant): string {
  const instant = requireCanonicalCegUtcInstant(filedAtUtc);
  const ms = Date.parse(instant);
  const epochDays = SKYREY_VERIFICATION_PARAMS_TESTNET_V1.epochDays;
  const dayIndex = floorDiv(ms - EPOCH_ZERO_MS, MS_PER_DAY);
  const epochIndex = floorDiv(dayIndex, epochDays);
  const nextEpochStartMs = EPOCH_ZERO_MS + (epochIndex + 1) * epochDays * MS_PER_DAY;
  const nextStart = canonicalizeCegUtcInstant(new Date(nextEpochStartMs).toISOString());
  return verificationEpochWindowSchedule(`cip.epoch.${epochIndex + 1}`, nextStart).epochId;
}