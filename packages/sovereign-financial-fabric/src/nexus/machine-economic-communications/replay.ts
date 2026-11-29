import type { MachineEconomicMessageEnvelope } from './types.ts';
import type { NormalizedMachineTelemetry } from './types.ts';

const DEFAULT_MAX_TELEMETRY_AGE_SECONDS = 900;
const DEFAULT_MAX_MESSAGE_AGE_SECONDS = 3600;

export type ReplayTracker = {
  readonly consumeNonce: (nonce: string, expiresAt: string) => boolean;
  readonly isNonceConsumed: (nonce: string) => boolean;
};

export function createReplayTracker(seedNonces: readonly string[] = []): ReplayTracker {
  const consumed = new Set(seedNonces);
  return Object.freeze({
    consumeNonce(nonce, _expiresAt) {
      if (consumed.has(nonce)) {
        return false;
      }
      consumed.add(nonce);
      return true;
    },
    isNonceConsumed(nonce) {
      return consumed.has(nonce);
    },
  });
}

export function evaluateMessageFreshness(
  envelope: MachineEconomicMessageEnvelope,
  nowUtc: string,
  maxAgeSeconds: number = DEFAULT_MAX_MESSAGE_AGE_SECONDS,
): { readonly fresh: boolean; readonly reason: string } {
  const nowMs = Date.parse(nowUtc);
  const createdMs = Date.parse(envelope.createdAt);
  const expiresMs = Date.parse(envelope.expiresAt);
  if (Number.isNaN(nowMs) || Number.isNaN(createdMs) || Number.isNaN(expiresMs)) {
    return { fresh: false, reason: 'invalid timestamp' };
  }
  if (nowMs > expiresMs) {
    return { fresh: false, reason: 'envelope expired' };
  }
  if (nowMs - createdMs > maxAgeSeconds * 1000) {
    return { fresh: false, reason: 'envelope too old for replay window' };
  }
  return { fresh: true, reason: 'ok' };
}

export function evaluateTelemetryFreshness(
  telemetry: NormalizedMachineTelemetry,
  nowUtc: string,
  maxAgeSeconds: number = DEFAULT_MAX_TELEMETRY_AGE_SECONDS,
): NormalizedMachineTelemetry {
  const nowMs = Date.parse(nowUtc);
  const observedMs = Date.parse(telemetry.observedAt);
  if (Number.isNaN(nowMs) || Number.isNaN(observedMs)) {
    return { ...telemetry, observationStatus: 'REJECTED' };
  }
  if (nowMs - observedMs > maxAgeSeconds * 1000) {
    return { ...telemetry, observationStatus: 'STALE' };
  }
  return telemetry;
}