import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  assertCitationAnchoredToCanonical,
  extractTextFromSnapshot,
  fullSnapshotByteSpan,
  normalizedTextDigest,
  normalizeExtractedTextNfc,
  presentCanonicalExcerpt,
  roundTripAlignmentSegment,
  snapshotCanonicalDigest,
  textExcerptDigest,
  type CipTranslationRecordV1,
  validateEvidenceCitationRef,
  validateTranslationRecord,
  evidenceBatchLeafForTranslationRecord,
} from './index.ts';

const GREEK_ORIGINAL = 'Η δημοκρατία είναι θεμέλιο.';
const ARABIC_ORIGINAL = 'الشفافية واجبة على المؤسسات العامة.';

function greekBytes(): Uint8Array {
  return new TextEncoder().encode(GREEK_ORIGINAL);
}

function arabicBytes(): Uint8Array {
  return new TextEncoder().encode(ARABIC_ORIGINAL);
}

function englishBytes(): Uint8Array {
  return new TextEncoder().encode('Transparency is required of public institutions.');
}

describe('CIP canonical text and translation', () => {
  it('NFC normalization makes visually identical text digest equally while byte spans stay exact', () => {
    const nfd = 'e\u0301tat';
    const nfc = '\u00e9tat';
    assert.notEqual(Buffer.from(nfd, 'utf8').compare(Buffer.from(nfc, 'utf8')), 0);
    assert.equal(normalizeExtractedTextNfc(nfd), normalizeExtractedTextNfc(nfc));
    assert.equal(normalizedTextDigest(nfd), normalizedTextDigest(nfc));

    const nfdBytes = new TextEncoder().encode(`Budget ${nfd} report`);
    const nfcBytes = new TextEncoder().encode(`Budget ${nfc} report`);
    const nfdDigest = snapshotCanonicalDigest(nfdBytes);
    const nfcDigest = snapshotCanonicalDigest(nfcBytes);
    assert.notEqual(nfdDigest, nfcDigest);

    const spanNfd = { offset: 7n, length: 5n };
    const spanNfc = { offset: 7n, length: 4n };
    assert.notEqual(spanNfd.length, spanNfc.length);
    const excerptNfd = textExcerptDigest({
      snapshotDigest: nfdDigest,
      span: spanNfd,
      extractionVersion: 1,
      contentType: 'text/plain',
      normalizedText: normalizeExtractedTextNfc(nfd),
    });
    const excerptNfc = textExcerptDigest({
      snapshotDigest: nfcDigest,
      span: spanNfc,
      extractionVersion: 1,
      contentType: 'text/plain',
      normalizedText: normalizeExtractedTextNfc(nfc),
    });
    assert.notEqual(excerptNfd, excerptNfc);
    assert.equal(
      normalizedTextDigest(extractTextFromSnapshot({
        contentType: 'text/plain',
        snapshotBytes: nfdBytes,
        byteSpan: spanNfd,
      }).normalizedText),
      normalizedTextDigest(extractTextFromSnapshot({
        contentType: 'text/plain',
        snapshotBytes: nfcBytes,
        byteSpan: spanNfc,
      }).normalizedText),
    );
  });

  it('round-trips Greek span alignment through translation record', () => {
    const snapshotBytes = greekBytes();
    const snapshotDigest = snapshotCanonicalDigest(snapshotBytes);
    const word = 'δημοκρατία';
    const byteOffset = BigInt(Buffer.from(GREEK_ORIGINAL, 'utf8').indexOf(word));
    const byteLength = BigInt(Buffer.from(word, 'utf8').length);
    const span = { offset: byteOffset, length: byteLength };

    const record: CipTranslationRecordV1 = {
      schemaVersion: 'cip.translation_record.v1',
      translationId: 'civic.tr.fixture.el-en.001',
      sourceSnapshotDigest: snapshotDigest,
      sourceByteSpan: span,
      targetLanguage: 'en',
      translatedText: 'democracy',
      translator: { kind: 'HUMAN', curatorId: 'curator.fixture.001' },
      alignment: [
        {
          translatedTextStart: 0n,
          translatedTextLength: 9n,
          sourceByteOffset: byteOffset,
          sourceByteLength: byteLength,
        },
      ],
      recordedAtUtc: '2026-08-14T12:00:00.000Z',
      legalReviewState: 'RESEARCH_REQUIRED',
    };
    validateTranslationRecord(record);

    const segment = record.alignment[0]!;
    const trip = roundTripAlignmentSegment(snapshotBytes, record, segment);
    assert.equal(trip.translatedSlice, 'democracy');
    assert.equal(Buffer.from(trip.canonicalBytes).toString('utf8'), word);

    const view = presentCanonicalExcerpt({
      snapshotBytes,
      contentType: 'text/plain',
      byteSpan: span,
      translation: record,
    });
    assert.equal(view.authoritativeText, word);
    assert.equal(view.presentation?.displayText, 'democracy');
    assert.equal(view.presentation?.machineTranslated, false);
  });

  it('round-trips Arabic (RTL) span alignment through translation record', () => {
    const snapshotBytes = arabicBytes();
    const snapshotDigest = snapshotCanonicalDigest(snapshotBytes);
    const word = 'الشفافية';
    const byteOffset = BigInt(Buffer.from(ARABIC_ORIGINAL, 'utf8').indexOf(word));
    const byteLength = BigInt(Buffer.from(word, 'utf8').length);
    const span = { offset: byteOffset, length: byteLength };

    const record: CipTranslationRecordV1 = {
      schemaVersion: 'cip.translation_record.v1',
      translationId: 'civic.tr.fixture.ar-en.001',
      sourceSnapshotDigest: snapshotDigest,
      sourceByteSpan: span,
      targetLanguage: 'en',
      translatedText: 'transparency',
      translator: {
        kind: 'MACHINE',
        modelId: 's3m.civic.translation',
        modelVersion: 'fixture.v1',
        proposalId: 'cip.mtp.fixture.ar-en.001',
      },
      alignment: [
        {
          translatedTextStart: 0n,
          translatedTextLength: 12n,
          sourceByteOffset: byteOffset,
          sourceByteLength: byteLength,
        },
      ],
      recordedAtUtc: '2026-08-14T12:00:00.000Z',
      legalReviewState: 'RESEARCH_REQUIRED',
    };
    validateTranslationRecord(record);

    const segment = record.alignment[0]!;
    const trip = roundTripAlignmentSegment(snapshotBytes, record, segment);
    assert.equal(trip.translatedSlice, 'transparency');
    assert.equal(Buffer.from(trip.canonicalBytes).toString('utf8'), word);

    const view = presentCanonicalExcerpt({
      snapshotBytes,
      contentType: 'text/plain',
      byteSpan: span,
      translation: record,
    });
    assert.equal(view.presentation?.machineTranslated, true);
    assert.equal(view.presentation?.modelId, 's3m.civic.translation');
    assert.equal(view.presentation?.modelVersion, 'fixture.v1');
  });

  it('rejects translation records as evidence citations', () => {
    assert.throws(
      () =>
        assertCitationAnchoredToCanonical({
          kind: 'TRANSLATION_RECORD',
          translationId: 'civic.tr.bad.001',
          translationDigest: 'a'.repeat(64),
        }),
      /translations cannot be cited/,
    );
    const canonical = validateEvidenceCitationRef({
      kind: 'CANONICAL_BYTE_SPAN',
      snapshotDigest: snapshotCanonicalDigest(englishBytes()),
      byteSpan: { offset: 0n, length: 12n },
    });
    assert.equal(canonical.kind, 'CANONICAL_BYTE_SPAN');
  });

  it('hashes translation records for evidence batch leaves', () => {
    const snapshotBytes = englishBytes();
    const record: CipTranslationRecordV1 = {
      schemaVersion: 'cip.translation_record.v1',
      translationId: 'civic.tr.fixture.en-el.001',
      sourceSnapshotDigest: snapshotCanonicalDigest(snapshotBytes),
      sourceByteSpan: fullSnapshotByteSpan(snapshotBytes),
      targetLanguage: 'el',
      translatedText: 'Η διαφάνεια απαιτείται.',
      translator: { kind: 'HUMAN', curatorId: 'curator.fixture.002' },
      alignment: [
        {
          translatedTextStart: 0n,
          translatedTextLength: 20n,
          sourceByteOffset: 0n,
          sourceByteLength: BigInt(snapshotBytes.length),
        },
      ],
      recordedAtUtc: '2026-08-14T12:00:00.000Z',
      legalReviewState: 'RESEARCH_REQUIRED',
    };
    const first = evidenceBatchLeafForTranslationRecord({
      batchId: 'civic.batch.fixture.001',
      leafIndex: 0n,
      record,
    });
    const second = evidenceBatchLeafForTranslationRecord({
      batchId: 'civic.batch.fixture.001',
      leafIndex: 0n,
      record,
    });
    assert.equal(first.evidenceDigest, second.evidenceDigest);
    assert.equal(first.leafDigest, second.leafDigest);
    assert.notEqual(first.evidenceDigest, first.leafDigest);
  });

  it('extracts canonical text without replacing snapshot bytes', () => {
    const snapshotBytes = englishBytes();
    const extracted = extractTextFromSnapshot({
      contentType: 'text/plain',
      snapshotBytes,
    });
    assert.equal(extracted.normalizedText, Buffer.from(snapshotBytes).toString('utf8'));
    assert.equal(snapshotCanonicalDigest(snapshotBytes), snapshotCanonicalDigest(snapshotBytes));
  });
});