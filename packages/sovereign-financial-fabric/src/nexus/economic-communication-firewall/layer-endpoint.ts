import { defaultEmpValidationEngine } from '../economic-message-protocol/validation-engine.ts';
import type { EmpDecryptedPayload, EmpValidationContext, NexusEconomicMessageEnvelope } from '../economic-message-protocol/types.ts';
import { detectImpersonationSignals } from './impersonation.ts';
import type { EcfIdentityContext, EcfLayerResult } from './types.ts';

const SUSPICIOUS_ATTACHMENT_PREFIXES = ['exe:', 'macro:', 'script:', 'payload:'];

export function evaluateEndpointLayer(input: {
  readonly envelope: NexusEconomicMessageEnvelope | null;
  readonly decryptedPayload: EmpDecryptedPayload | null;
  readonly validationCtx: EmpValidationContext;
  readonly identity: EcfIdentityContext;
  readonly attachmentSha256: string | null;
  readonly attachmentAllowed: boolean;
}): EcfLayerResult {
  if (input.envelope === null) {
    return Object.freeze({ ok: true, layer: 'ENDPOINT', reasonCodes: ['ENDPOINT_SKIPPED_NO_MESSAGE'] });
  }

  const impersonation = detectImpersonationSignals({
    envelope: input.envelope,
    identity: input.identity,
    decryptedPayload: input.decryptedPayload,
  });
  if (!impersonation.ok) {
    return Object.freeze({ ok: false, layer: 'ENDPOINT', reasonCodes: impersonation.reasonCodes });
  }

  const validation = defaultEmpValidationEngine.validateEnvelope(
    input.envelope,
    input.validationCtx,
    input.decryptedPayload ?? undefined,
  );
  if (!validation.ok) {
    return Object.freeze({
      ok: false,
      layer: 'ENDPOINT',
      reasonCodes: [`EMP_${validation.code}`, validation.message],
    });
  }

  if (input.attachmentSha256 !== null) {
    if (!input.attachmentAllowed) {
      return Object.freeze({ ok: false, layer: 'ENDPOINT', reasonCodes: ['SUSPICIOUS_ATTACHMENT_BLOCKED'] });
    }
    const lower = input.attachmentSha256.toLowerCase();
    if (SUSPICIOUS_ATTACHMENT_PREFIXES.some((p) => lower.startsWith(p))) {
      return Object.freeze({ ok: false, layer: 'ENDPOINT', reasonCodes: ['MALICIOUS_ATTACHMENT_SIGNATURE'] });
    }
  }

  return Object.freeze({ ok: true, layer: 'ENDPOINT', reasonCodes: ['ENDPOINT_SCHEMA_OK'] });
}