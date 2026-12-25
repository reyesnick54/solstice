import { createHmac } from 'node:crypto';

import { civicRecordDigest } from '../codec/hash.ts';
import { TESTIMONY_KEY_COMMITMENT_DOMAIN } from './constants.ts';

const COMMITMENT_SALT = Buffer.from('cip.testimony.key_commitment.v1', 'utf8');

export function testimonyDataKeyDigest(dataKey: Uint8Array): string {
  const mac = createHmac('sha256', COMMITMENT_SALT).update(Buffer.from(dataKey)).digest('hex');
  return civicRecordDigest(TESTIMONY_KEY_COMMITMENT_DOMAIN, {
    schemaVersion: 'cip.testimony.key_commitment.v1',
    commitment: mac,
  });
}

export function verifyTestimonyDataKeyCommitment(dataKey: Uint8Array, commitmentDigest: string): boolean {
  return testimonyDataKeyDigest(dataKey) === commitmentDigest;
}