/**
 * HMAC-SHA-256 key commitment for testimony data keys (Wave 10 P10.3).
 */

import { createHmac } from 'node:crypto';

import { AES_GCM_KEY_BYTES } from './algorithms.ts';
import { securityErr, securityOk, type SecurityResult } from './errors.ts';

const COMMITMENT_DOMAIN = Buffer.from('sunrey/security/testimony_data_key_commit/v1', 'utf8');

export function testimonyDataKeyCommitment(
  commitmentKey: Buffer,
  dataKey: Uint8Array,
  bindingContext: Uint8Array,
): SecurityResult<Buffer> {
  if (commitmentKey.length !== AES_GCM_KEY_BYTES) {
    return securityErr('UNSUPPORTED_ALGORITHM', 'commitment key must be 32 bytes');
  }
  if (dataKey.length !== AES_GCM_KEY_BYTES) {
    return securityErr('CIPHERTEXT_MALFORMED', 'data key must be 32 bytes');
  }
  const mac = createHmac('sha256', commitmentKey)
    .update(COMMITMENT_DOMAIN)
    .update(bindingContext)
    .update(dataKey)
    .digest();
  return securityOk(mac);
}

export function verifyTestimonyDataKeyCommitment(
  commitmentKey: Buffer,
  dataKey: Uint8Array,
  bindingContext: Uint8Array,
  expectedMac: Uint8Array,
): SecurityResult<void> {
  const computed = testimonyDataKeyCommitment(commitmentKey, dataKey, bindingContext);
  if (!computed.ok) {
    return computed;
  }
  if (computed.value.length !== expectedMac.length) {
    return securityErr('AUTHENTICATION_FAILED', 'key commitment length mismatch');
  }
  let diff = 0;
  for (let i = 0; i < computed.value.length; i += 1) {
    diff |= computed.value[i]! ^ expectedMac[i]!;
  }
  if (diff !== 0) {
    return securityErr('AUTHENTICATION_FAILED', 'testimony data key commitment mismatch');
  }
  return securityOk(undefined);
}