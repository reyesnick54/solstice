/**
 * Least-privilege signing port — callers request scoped operations, not raw key material.
 */

export type SigningScope =
  | 'PEI_INTENT_V1'
  | 'VER_RECEIPT_V1'
  | 'INSTITUTIONAL_CERTIFICATE_V1'
  | 'NEXUS_DEVICE_MESSAGE_V1'
  | 'VALIDATOR_BLOCK_V1';

export type NarrowSigningRequest = {
  readonly scope: SigningScope;
  readonly principalRef: string;
  readonly payloadDigestHex: string;
  readonly protocolVersion: string;
  readonly mayExportPrivateKey: false;
};

export type NarrowSigningResult =
  | { readonly ok: true; readonly signatureHex: string; readonly keyId: string; readonly keyVersion: number }
  | { readonly ok: false; readonly reason: string };

export interface NarrowSigningPort {
  signScoped(request: NarrowSigningRequest): Promise<NarrowSigningResult>;
}

export function assertNarrowSigningRequest(request: NarrowSigningRequest): void {
  if (request.mayExportPrivateKey !== false) {
    throw new Error('narrow signing forbids private key export');
  }
  if (!/^[0-9a-f]{64}$/i.test(request.payloadDigestHex)) {
    throw new Error('payload digest must be SHA-256 hex');
  }
  if (!request.protocolVersion.startsWith('sunrey.')) {
    throw new Error('invalid protocol version domain');
  }
}

export class SimulationNarrowSigningPort implements NarrowSigningPort {
  async signScoped(request: NarrowSigningRequest): Promise<NarrowSigningResult> {
    assertNarrowSigningRequest(request);
    const { createHmac } = await import('node:crypto');
    const material = [request.scope, request.principalRef, request.payloadDigestHex].join('|');
    const signatureHex = createHmac('sha256', Buffer.from(`sim:${request.scope}`, 'utf8'))
      .update(material, 'utf8')
      .digest('hex');
    return Object.freeze({
      ok: true,
      signatureHex,
      keyId: `sim-narrow-${request.scope}`,
      keyVersion: 1,
    });
  }
}