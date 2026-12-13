import { createHash, createHmac } from 'node:crypto';

/**
 * Kraken Spot REST request signing.
 * API-Sign = base64( HMAC-SHA512( base64decode(secret), uriPath + SHA256(nonce + postData) ) )
 * Verified against Kraken's published test vector in venue-gateway.test.ts.
 */
export function signKrakenRequest(input: {
  readonly uriPath: string;
  readonly nonce: string;
  readonly postData: string;
  readonly secretBase64: string;
}): string {
  const inner = createHash('sha256').update(input.nonce + input.postData).digest();
  const message = Buffer.concat([Buffer.from(input.uriPath, 'utf8'), inner]);
  return createHmac('sha512', Buffer.from(input.secretBase64, 'base64')).update(message).digest('base64');
}

/** URL-encoded form body with `nonce` first, as Kraken's signing guide requires. */
export function encodeKrakenForm(nonce: string, params: Readonly<Record<string, string>>): string {
  const pairs: string[] = [`nonce=${encodeURIComponent(nonce)}`];
  for (const [key, value] of Object.entries(params)) {
    if (key === 'nonce') continue;
    pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
  }
  return pairs.join('&');
}

export function decodeKrakenForm(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (body.length === 0) return out;
  for (const part of body.split('&')) {
    const eq = part.indexOf('=');
    const key = decodeURIComponent(eq === -1 ? part : part.slice(0, eq));
    const value = eq === -1 ? '' : decodeURIComponent(part.slice(eq + 1).replace(/\+/g, ' '));
    out[key] = value;
  }
  return out;
}

/**
 * Deterministic Kraken `cl_ord_id` for a HELIOS external operation id.
 * Kraken accepts a 32-hex "short UUID". The same operation always maps to the
 * same client id, which is what makes timeout reconciliation possible.
 */
export function krakenClientOrderId(externalOperationId: string): string {
  return createHash('sha256').update(`helios:${externalOperationId}`).digest('hex').slice(0, 32);
}
