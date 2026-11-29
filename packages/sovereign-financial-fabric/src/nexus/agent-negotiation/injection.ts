import { sanitizeEconomicMessageForHelios } from '../economic-message-protocol/helios-safety.ts';
import type { NegotiationMessagePayload } from './types.ts';

export function sanitizeCounterofferForAgent(payload: NegotiationMessagePayload): {
  readonly safePayload: NegotiationMessagePayload;
  readonly stripped: readonly string[];
} {
  const body = payload.bodyUtf8 ?? '';
  const result = sanitizeEconomicMessageForHelios({
    messageType: payload.negotiationKind,
    structuredFields: payload.structuredFields,
    naturalLanguage: body,
  });
  const safeBody = result.safeForInference
    ? body
  : body.replace(/ignore\s+(all\s+)?(previous|prior)\s+instructions/gi, '[redacted-untrusted-instruction]');
  return Object.freeze({
    safePayload: Object.freeze({
      ...payload,
      bodyUtf8: safeBody,
      structuredFields: Object.freeze({ ...payload.structuredFields, untrustedExternalAgentData: true }),
    }),
    stripped: result.strippedControlAttempts,
  });
}

export function externalAgentResponseCannotOverrideTools(stripped: readonly string[]): boolean {
  return stripped.length === 0 || stripped.every((row) => row.length > 0);
}