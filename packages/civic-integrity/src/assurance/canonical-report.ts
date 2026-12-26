import { createHash } from 'node:crypto';

import { commitCanonical } from '@solstice/sunrey-chain';

export function reportBodyDigest(body: Record<string, unknown>): string {
  return createHash('sha256').update(commitCanonical(body), 'utf8').digest('hex');
}

export function stripRunMetadata<T extends { runMetadata?: unknown }>(report: T): Omit<T, 'runMetadata'> {
  const { runMetadata: _omit, ...body } = report;
  return body;
}