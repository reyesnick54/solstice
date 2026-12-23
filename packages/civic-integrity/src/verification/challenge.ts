import type { ClaimVerificationContextV1 } from './types.ts';
import type { SkyreyPobvParameters } from './params.ts';

/** C5: challenge window elapsed and no successful challenge (Wave 6 / P6.9 semantics). */
export function challengeWindowClear(
  context: ClaimVerificationContextV1,
  nowUtc: string,
  params: SkyreyPobvParameters,
): boolean {
  if (context.successfulChallenge) {
    return false;
  }
  const opened = Date.parse(context.challengeWindowOpenedAtUtc);
  const now = Date.parse(nowUtc);
  if (Number.isNaN(opened) || Number.isNaN(now)) {
    throw new TypeError('invalid UTC instants for challenge window');
  }
  const windowMs = Number(params.challengeWindowDays) * 86_400_000;
  return now - opened >= windowMs;
}