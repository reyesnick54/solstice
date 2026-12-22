import { civicDomainDigest } from '../codec/hash.ts';
import type { CipCanonicalCitationRef } from '../sources/citation.ts';

export function digestRebuttalBody(
  claimId: string,
  statementUtf8: Uint8Array,
  citations: readonly CipCanonicalCitationRef[],
): string {
  const ordered = [...citations].sort((a, b) => {
    const byDigest = a.snapshotDigest.localeCompare(b.snapshotDigest);
    if (byDigest !== 0) {
      return byDigest;
    }
    const off = a.byteSpan.offset < b.byteSpan.offset ? -1 : a.byteSpan.offset > b.byteSpan.offset ? 1 : 0;
    if (off !== 0) {
      return off;
    }
    return a.byteSpan.length < b.byteSpan.length ? -1 : a.byteSpan.length > b.byteSpan.length ? 1 : 0;
  });
  const chunks: Uint8Array[] = [
    new TextEncoder().encode(claimId),
    new Uint8Array([0]),
    statementUtf8,
    new Uint8Array([0]),
  ];
  for (const c of ordered) {
    chunks.push(new TextEncoder().encode(`${c.snapshotDigest}:${c.byteSpan.offset}:${c.byteSpan.length}`));
  }
  const total = chunks.reduce((sum, part) => sum + part.length, 0);
  const payload = new Uint8Array(total);
  let offset = 0;
  for (const part of chunks) {
    payload.set(part, offset);
    offset += part.length;
  }
  return civicDomainDigest('sunrey/civic/rebuttal_body/v1', payload);
}