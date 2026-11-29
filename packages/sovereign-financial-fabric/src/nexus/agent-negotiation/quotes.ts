import { createHmac } from 'node:crypto';

import { objectCommitmentId } from '@solstice/sff-shared-foundations';

import type { AgentCapabilityManifestPublic, CommercialQuote } from './types.ts';

const QUOTE_COMMITMENT_DOMAIN = 'SFF_NEXUS_ECONOMIC_MESSAGE_V1' as const;

function quoteMaterial(quote: Omit<CommercialQuote, 'quoteCommitmentId' | 'signatureHex'>): string {
  return JSON.stringify({
    domain: QUOTE_COMMITMENT_DOMAIN,
    quoteId: quote.quoteId,
    providerAgentRef: quote.providerAgentRef,
    serviceCapabilityRef: quote.serviceCapabilityRef,
    priceMinor: quote.priceMinor.toString(),
    currency: quote.currency,
    availableCapacity: quote.availableCapacity,
    deliverySchedule: quote.deliverySchedule,
    quoteExpiresAt: quote.quoteExpiresAt,
  });
}

export function quoteCommitmentId(quote: Omit<CommercialQuote, 'quoteCommitmentId' | 'signatureHex'>): string {
  return objectCommitmentId(QUOTE_COMMITMENT_DOMAIN, JSON.parse(quoteMaterial(quote)) as Record<string, unknown>);
}

export function signCommercialQuote(
  quote: Omit<CommercialQuote, 'quoteCommitmentId' | 'signatureHex'>,
  signingSecretUtf8: string,
): CommercialQuote {
  const commitment = quoteCommitmentId(quote);
  const signatureHex = createHmac('sha256', signingSecretUtf8).update(quoteMaterial(quote)).digest('hex');
  return Object.freeze({ ...quote, quoteCommitmentId: commitment, signatureHex });
}

export function verifyCommercialQuote(
  quote: CommercialQuote,
  signingSecretUtf8: string,
  nowUtc: string,
  providerManifest: AgentCapabilityManifestPublic | null,
): { readonly ok: boolean; readonly refusalCodes: readonly string[] } {
  const refusalCodes: string[] = [];
  const expectedCommitment = quoteCommitmentId(quote);
  if (expectedCommitment !== quote.quoteCommitmentId) {
    refusalCodes.push('QUOTE_COMMITMENT_MISMATCH');
  }
  const expectedSig = createHmac('sha256', signingSecretUtf8).update(quoteMaterial(quote)).digest('hex');
  if (expectedSig !== quote.signatureHex) {
    refusalCodes.push('QUOTE_SIGNATURE_INVALID');
  }
  if (quote.quoteExpiresAt <= nowUtc) {
    refusalCodes.push('QUOTE_EXPIRED');
  }
  if (!providerManifest) {
    refusalCodes.push('PROVIDER_MANIFEST_MISSING');
  } else {
    if (providerManifest.agentIdentityRef !== quote.providerAgentRef) {
      refusalCodes.push('PROVIDER_IDENTITY_MISMATCH');
    }
    if (providerManifest.revocationStatus !== 'ACTIVE') {
      refusalCodes.push('PROVIDER_REVOKED');
    }
    if (!providerManifest.economicCapabilityRefs.includes(quote.serviceCapabilityRef)) {
      refusalCodes.push('SERVICE_CAPABILITY_MISMATCH');
    }
  }
  return Object.freeze({ ok: refusalCodes.length === 0, refusalCodes: Object.freeze(refusalCodes) });
}

export function collectVerifiedQuotes(input: {
  readonly quotes: readonly CommercialQuote[];
  readonly nowUtc: string;
  readonly manifestSecrets: ReadonlyMap<string, string>;
  readonly manifestsByAgent: ReadonlyMap<string, AgentCapabilityManifestPublic>;
}): { readonly verified: readonly CommercialQuote[]; readonly rejected: readonly { quoteId: string; codes: readonly string[] }[] } {
  const verified: CommercialQuote[] = [];
  const rejected: { quoteId: string; codes: readonly string[] }[] = [];
  for (const quote of input.quotes) {
    const secret = input.manifestSecrets.get(quote.providerAgentRef);
    const manifest = input.manifestsByAgent.get(quote.providerAgentRef) ?? null;
    if (!secret) {
      rejected.push({ quoteId: quote.quoteId, codes: ['PROVIDER_SECRET_MISSING'] });
      continue;
    }
    const result = verifyCommercialQuote(quote, secret, input.nowUtc, manifest);
    if (result.ok) {
      verified.push(quote);
    } else {
      rejected.push({ quoteId: quote.quoteId, codes: result.refusalCodes });
    }
  }
  return Object.freeze({
    verified: Object.freeze(verified),
    rejected: Object.freeze(rejected),
  });
}