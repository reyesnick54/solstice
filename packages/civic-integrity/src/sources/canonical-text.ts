import { createHash } from 'node:crypto';

import { encodeString, encodeU64 } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';
import { assertPositiveByteSpan, sliceCanonicalBytes, type CipByteSpan } from './spans.ts';

export const CIP_TEXT_EXTRACTION_VERSION = 1 as const;

export type CipSnapshotContentType = 'text/plain' | 'text/html' | 'application/pdf';

export type CipExtractedText = Readonly<{
  readonly extractionVersion: typeof CIP_TEXT_EXTRACTION_VERSION;
  readonly contentType: CipSnapshotContentType;
  readonly normalizedText: string;
}>;

export function snapshotCanonicalDigest(snapshotBytes: Uint8Array): string {
  return createHash('sha256').update(snapshotBytes).digest('hex');
}

export function normalizeExtractedTextNfc(text: string): string {
  return text.normalize('NFC');
}

export function encodeTextExcerptPayload(input: {
  readonly snapshotDigest: string;
  readonly span: CipByteSpan;
  readonly extractionVersion: number;
  readonly contentType: CipSnapshotContentType;
  readonly normalizedTextDigest: string;
}): Buffer {
  return Buffer.concat([
    encodeString(input.snapshotDigest),
    encodeU64(input.span.offset),
    encodeU64(input.span.length),
    encodeU64(BigInt(input.extractionVersion)),
    encodeString(input.contentType),
    encodeString(input.normalizedTextDigest),
  ]);
}

export function normalizedTextDigest(normalizedText: string): string {
  const nfc = normalizeExtractedTextNfc(normalizedText);
  const textBytes = Buffer.from(nfc, 'utf8');
  return civicDomainDigest('sunrey/civic/extracted_text/v1', textBytes);
}

export function textExcerptDigest(input: {
  readonly snapshotDigest: string;
  readonly span: CipByteSpan;
  readonly extractionVersion: number;
  readonly contentType: CipSnapshotContentType;
  readonly normalizedText: string;
}): string {
  const payload = encodeTextExcerptPayload({
    snapshotDigest: input.snapshotDigest,
    span: input.span,
    extractionVersion: input.extractionVersion,
    contentType: input.contentType,
    normalizedTextDigest: normalizedTextDigest(input.normalizedText),
  });
  return civicDomainDigest('sunrey/civic/text_excerpt/v1', payload);
}

function decodeUtf8Span(snapshotBytes: Uint8Array, span: CipByteSpan): string {
  const slice = sliceCanonicalBytes(snapshotBytes, span);
  return Buffer.from(slice).toString('utf8');
}

function stripHtmlToText(html: string): string {
  const withoutTags = html.replace(/<[^>]+>/g, ' ');
  return withoutTags.replace(/\s+/g, ' ').trim();
}

export function extractTextFromSnapshot(input: {
  readonly contentType: CipSnapshotContentType;
  readonly snapshotBytes: Uint8Array;
  readonly byteSpan?: CipByteSpan;
}): CipExtractedText {
  const fullSpan: CipByteSpan = input.byteSpan ?? {
    offset: 0n,
    length: BigInt(input.snapshotBytes.length),
  };
  const raw = decodeUtf8Span(input.snapshotBytes, fullSpan);
  const stripped = input.contentType === 'text/html' ? stripHtmlToText(raw) : raw;
  return Object.freeze({
    extractionVersion: CIP_TEXT_EXTRACTION_VERSION,
    contentType: input.contentType,
    normalizedText: normalizeExtractedTextNfc(stripped),
  });
}

export function fullSnapshotByteSpan(snapshotBytes: Uint8Array): CipByteSpan {
  return Object.freeze({ offset: 0n, length: BigInt(snapshotBytes.length) });
}