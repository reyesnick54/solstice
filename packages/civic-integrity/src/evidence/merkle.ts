import { createHash } from 'node:crypto';

import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';

function internalHash(left: string, right: string): string {
  const payload = Buffer.concat([encodeString(left), encodeString(right)]);
  return civicDomainDigest('sunrey/civic/evidence_batch_internal/v1', payload);
}

export function civicEvidenceBatchRoot(leafDigests: readonly string[]): string {
  if (leafDigests.length === 0) {
    return civicDomainDigest('sunrey/civic/evidence_batch_root/v1', Buffer.from('empty', 'utf8'));
  }
  let level = [...leafDigests].sort();
  while (level.length > 1) {
    const next: string[] = [];
    for (let index = 0; index < level.length; index += 2) {
      if (index + 1 >= level.length) {
        next.push(level[index]!);
        continue;
      }
      next.push(internalHash(level[index]!, level[index + 1]!));
    }
    level = next;
  }
  const rootPayload = encodeString(level[0]!);
  return civicDomainDigest('sunrey/civic/evidence_batch_root/v1', rootPayload);
}

export function stableLeafOrder<T>(items: readonly T[], key: (item: T) => string): readonly T[] {
  return Object.freeze([...items].sort((a, b) => key(a).localeCompare(key(b))));
}

export function hashSortedHexList(values: readonly string[]): string {
  const payload = Buffer.from(values.join('\n'), 'utf8');
  return createHash('sha256').update(payload).digest('hex');
}