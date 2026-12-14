import { asUtcInstant, type UtcInstant } from '@solstice/domain';

const MS_DAY = 24 * 60 * 60 * 1000;
const MS_30_MIN = 30 * 60 * 1000;

/** US equity session open 9:30 America/New_York approximated for scheduling (weekdays). */
export function isUsEquityMarketSession(nowUtc: UtcInstant): boolean {
  const d = new Date(nowUtc);
  const day = d.getUTCDay();
  if (day === 0 || day === 6) return false;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
  }).formatToParts(d);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const minutes = hour * 60 + minute;
  return minutes >= 9 * 60 + 30 && minutes < 16 * 60;
}

export function shouldRunDailyPublicDataPull(nowUtc: UtcInstant, lastDailyPullAt: UtcInstant | null): boolean {
  if (!lastDailyPullAt) return true;
  const nowMs = Date.parse(nowUtc);
  const lastMs = Date.parse(lastDailyPullAt);
  if (!Number.isFinite(nowMs) || !Number.isFinite(lastMs)) return true;
  return nowMs - lastMs >= MS_DAY;
}

export function shouldRunEdgarFilingsPull(
  nowUtc: UtcInstant,
  lastEdgarPullAt: UtcInstant | null,
): boolean {
  if (!isUsEquityMarketSession(nowUtc)) return false;
  if (!lastEdgarPullAt) return true;
  const nowMs = Date.parse(nowUtc);
  const lastMs = Date.parse(lastEdgarPullAt);
  if (!Number.isFinite(nowMs) || !Number.isFinite(lastMs)) return true;
  return nowMs - lastMs >= MS_30_MIN;
}

export function nextEdgarFilingsPullAt(fromUtc: UtcInstant, lastEdgarPullAt: UtcInstant | null): UtcInstant {
  const candidate = asUtcInstant(new Date(Date.parse(fromUtc) + MS_30_MIN).toISOString());
  if (!lastEdgarPullAt) return candidate;
  const nextMs = Math.max(Date.parse(lastEdgarPullAt) + MS_30_MIN, Date.parse(fromUtc));
  return asUtcInstant(new Date(nextMs).toISOString());
}