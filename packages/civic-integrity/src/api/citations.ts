import { sha256Hex } from '@solstice/security';

import type { CipCanonicalCitationRef } from '../sources/citation.ts';
import { validateEvidenceCitationRef } from '../sources/citation.ts';
import { CIP_API_MAX_UPLOAD_UTF8_BYTES } from './limits.ts';

export type CivicApiSourceRef =
  | Readonly<{ readonly kind: 'URL'; readonly url: string }>
  | Readonly<{ readonly kind: 'DOCUMENT_DIGEST'; readonly digest: string }>;

export type CivicApiDocumentUpload = Readonly<{
  readonly digest: string;
  readonly contentUtf8: string;
}>;

function assertHexDigest64(digest: string): void {
  if (!/^[0-9a-f]{64}$/.test(digest)) {
    throw new TypeError('digest must be 64-char lowercase hex sha256');
  }
}

export function digestUploadedDocument(contentUtf8: string): string {
  const bytes = new TextEncoder().encode(contentUtf8);
  if (bytes.byteLength > CIP_API_MAX_UPLOAD_UTF8_BYTES) {
    throw new RangeError('uploaded document exceeds size cap');
  }
  return sha256Hex(Buffer.from(bytes));
}

export function citationForUploadedDocument(digest: string, contentUtf8: string): CipCanonicalCitationRef {
  assertHexDigest64(digest);
  const computed = digestUploadedDocument(contentUtf8);
  if (computed !== digest) {
    throw new TypeError('upload digest does not match content');
  }
  const byteLength = BigInt(new TextEncoder().encode(contentUtf8).byteLength);
  return validateEvidenceCitationRef({
    kind: 'CANONICAL_BYTE_SPAN',
    snapshotDigest: digest,
    byteSpan: Object.freeze({ offset: 0n, length: byteLength }),
  });
}

/** URL sources resolve to fixture snapshot digests registered by the API store (untrusted text only). */
export function citationForUrlFixture(input: {
  readonly url: string;
  readonly snapshotDigest: string;
  readonly byteLength: bigint;
}): CipCanonicalCitationRef {
  assertHexDigest64(input.snapshotDigest);
  return validateEvidenceCitationRef({
    kind: 'CANONICAL_BYTE_SPAN',
    snapshotDigest: input.snapshotDigest,
    byteSpan: Object.freeze({ offset: 0n, length: input.byteLength }),
  });
}

export function mapApiSourcesToCitations(input: {
  readonly sources: readonly CivicApiSourceRef[];
  readonly resolveUrlSnapshot: (url: string) => { readonly snapshotDigest: string; readonly byteLength: bigint } | null;
  readonly resolveDocumentUtf8: (digest: string) => string | null;
}): CipCanonicalCitationRef[] {
  const citations: CipCanonicalCitationRef[] = [];
  for (const source of input.sources) {
    if (source.kind === 'URL') {
      const resolved = input.resolveUrlSnapshot(source.url);
      if (resolved === null) {
        throw new TypeError(`unknown source url fixture: ${source.url}`);
      }
      citations.push(citationForUrlFixture({ url: source.url, ...resolved }));
      continue;
    }
    const contentUtf8 = input.resolveDocumentUtf8(source.digest);
    if (contentUtf8 === null) {
      throw new TypeError(`unknown uploaded document digest: ${source.digest}`);
    }
    citations.push(citationForUploadedDocument(source.digest, contentUtf8));
  }
  return citations;
}