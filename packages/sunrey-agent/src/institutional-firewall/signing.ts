import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/** Simulation-only HMAC for agent capability and transaction-bound credentials. Not Execution Authority. */
export function agentFirewallHmacHex(secretUtf8: string, payload: string): string {
  return createHmac('sha256', Buffer.from(secretUtf8, 'utf8')).update(payload, 'utf8').digest('hex');
}

export function agentFirewallVerifyHmac(secretUtf8: string, payload: string, signatureHex: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(signatureHex)) {
    return false;
  }
  const expected = Buffer.from(agentFirewallHmacHex(secretUtf8, payload), 'hex');
  const actual = Buffer.from(signatureHex, 'hex');
  if (expected.length !== actual.length) {
    return false;
  }
  return timingSafeEqual(expected, actual);
}

export function agentFirewallContentHash(parts: readonly string[]): string {
  return createHash('sha256').update(parts.join('\u001f'), 'utf8').digest('hex');
}