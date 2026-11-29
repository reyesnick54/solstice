import { createHash, createHmac } from 'node:crypto';

import type { Sff3CorrelationId } from '../../correlation/index.ts';
import type { NexusRelayProtocolVersion } from './types.ts';

/**
 * Routing metadata only. Application plaintext and payment credentials stay in encrypted payload refs.
 */
export type RelayEnvelope = {
  readonly envelopeId: string;
  readonly correlationId: Sff3CorrelationId;
  readonly protocolVersion: NexusRelayProtocolVersion;
  readonly senderServiceRef: string;
  readonly recipientServiceRef: string;
  readonly ciphertextRef: string;
  readonly contentType: 'ECONOMIC_MESSAGE' | 'NEGOTIATION_FRAME';
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly nonce: string;
  readonly signature: string;
};

export type UnsignedRelayEnvelope = Omit<RelayEnvelope, 'signature'>;

const MAX_ENVELOPE_BYTES = 65_536;
const ENVELOPE_SIGNATURE_DOMAIN = 'SFF_NEXUS_RELAY_ENVELOPE_V1';

export function envelopeCanonicalBytes(input: UnsignedRelayEnvelope): Buffer {
  return Buffer.from(
    JSON.stringify({
      domain: ENVELOPE_SIGNATURE_DOMAIN,
      envelopeId: input.envelopeId,
      correlationId: input.correlationId,
      protocolVersion: input.protocolVersion,
      senderServiceRef: input.senderServiceRef,
      recipientServiceRef: input.recipientServiceRef,
      ciphertextRef: input.ciphertextRef,
      contentType: input.contentType,
      createdAt: input.createdAt,
      expiresAt: input.expiresAt,
      nonce: input.nonce,
    }),
    'utf8',
  );
}

export function signRelayEnvelope(
  input: UnsignedRelayEnvelope,
  participantSecret: string,
): RelayEnvelope {
  const mac = createHmac('sha256', participantSecret).update(envelopeCanonicalBytes(input)).digest('hex');
  return Object.freeze({ ...input, signature: mac });
}

export function verifyRelayEnvelope(envelope: RelayEnvelope, participantSecret: string): boolean {
  const { signature, ...unsigned } = envelope;
  const expected = createHmac('sha256', participantSecret).update(envelopeCanonicalBytes(unsigned)).digest('hex');
  return expected === signature;
}

export function relayEnvelopeByteSize(envelope: RelayEnvelope): number {
  return Buffer.byteLength(JSON.stringify(envelope), 'utf8');
}

export function validateRelayEnvelopeShape(envelope: RelayEnvelope, nowIso: string): string | null {
  if (!envelope.envelopeId || !envelope.ciphertextRef) {
    return 'missing envelopeId or ciphertextRef';
  }
  if (envelope.ciphertextRef.includes('plaintext') || envelope.ciphertextRef.startsWith('raw:')) {
    return 'plaintext payload references are rejected';
  }
  if (relayEnvelopeByteSize(envelope) > MAX_ENVELOPE_BYTES) {
    return 'envelope exceeds max size';
  }
  if (envelope.expiresAt <= nowIso) {
    return 'envelope expired';
  }
  if (envelope.createdAt > envelope.expiresAt) {
    return 'invalid createdAt/expiresAt ordering';
  }
  return null;
}

export function envelopeIdempotencyKey(envelope: RelayEnvelope): string {
  return createHash('sha256')
    .update(`${envelope.senderServiceRef}|${envelope.recipientServiceRef}|${envelope.nonce}`)
    .digest('hex');
}