import { buildNexusEconomicMessageEnvelope, routingMetadataFromEnvelope, type BuildEmpEnvelopeInput } from './builder.ts';
import { defaultEmpSchemaRegistry } from './schema-registry.ts';
import { defaultEmpValidationEngine } from './validation-engine.ts';
import type { EmpDecryptedPayload, EmpValidationContext, NexusEconomicMessageEnvelope } from './types.ts';

export const NexusEmpSdk = Object.freeze({
  buildMessage: (input: BuildEmpEnvelopeInput): NexusEconomicMessageEnvelope => buildNexusEconomicMessageEnvelope(input),
  validateMessage: (
    envelope: NexusEconomicMessageEnvelope,
    ctx: EmpValidationContext,
    decrypted?: EmpDecryptedPayload,
  ) => defaultEmpValidationEngine.validateEnvelope(envelope, ctx, decrypted),
  routingMetadata: routingMetadataFromEnvelope,
  schemaRegistry: defaultEmpSchemaRegistry,
  parsePayloadSchema(payload: EmpDecryptedPayload): string {
    return payload.payloadSchema;
  },
});