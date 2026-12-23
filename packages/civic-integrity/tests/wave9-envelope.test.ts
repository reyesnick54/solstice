import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import { civicDomainDigest, civicRecordDigest } from '../src/codec/hash.ts';
import {
  CIP_API_STATE_NOT_APPLICABLE,
  assertCipApiPayloadI4Safe,
  cipApiEnvelopeNotModified,
  cipApiError,
  cipApiStateFromTradingProfile,
  cipApiWeakEtag,
  decodeCipListCursor,
  encodeCipListCursor,
  formatQ32Api,
  httpStatusForCipApiError,
  parseCipApiAsOfParam,
  parseCipApiIfNoneMatch,
  parseCipApiReadModeParam,
  parseQ32Api,
} from '../src/api/conventions.ts';
import {
  CIP_API_ENVELOPE_HASH_DOMAIN,
  CIP_API_ENVELOPE_SCHEMA,
  assertCipApiEnvelopeShape,
  computeCipApiEnvelopeDigest,
  sealCipApiErrorEnvelope,
  sealCipApiSuccessEnvelope,
} from '../src/api/envelope.ts';

const FIXTURE_NOW = asUtcInstant('2026-06-15T12:00:00.000Z');

describe('P9.1 Civic API envelope and Wave 9 conventions', () => {
  it('seals success envelope with schema cip.api_envelope.v1', () => {
    const envelope = sealCipApiSuccessEnvelope({
      requestId: 'req_wave9',
      generatedAtUtc: FIXTURE_NOW,
      layer: null,
      state: cipApiStateFromTradingProfile('testnet'),
      query: Object.freeze({ asOfUtc: FIXTURE_NOW, readMode: 'asPublished' }),
      data: Object.freeze({ schema: 'cip.health.v1', ok: true }),
    });
    assert.equal(envelope.schemaVersion, CIP_API_ENVELOPE_SCHEMA);
    assert.equal(envelope.apiVersion, 'v1');
    assert.equal(envelope.legalReviewState, 'RESEARCH_REQUIRED');
    assert.equal(envelope.error, null);
    assert.equal(envelope.state.dataState, 'SKYREY_TEST_COIN_TESTNET');
    assert.equal(envelope.state.networkState, 'testnet');
    assert.equal(envelope.state.testCoinLabel, 'NON_PRODUCTION_TEST_COINS');
    assert.equal(envelope.etag, cipApiWeakEtag(envelope.envelopeDigest));
    assertCipApiEnvelopeShape(envelope);
  });

  it('maps simulation and live trading profiles to distinct state blocks', () => {
    const simulation = cipApiStateFromTradingProfile('simulation');
    assert.equal(simulation.dataState, 'SKYREY_TEST_COIN_SIMULATION');
    const live = cipApiStateFromTradingProfile('live');
    assert.equal(live.networkState, 'live');
    assert.equal(live.testCoinLabel, null);
    assert.equal(CIP_API_STATE_NOT_APPLICABLE.networkState, 'NOT_APPLICABLE');
  });

  it('uses domain-separated digest sunrey/civic/api_envelope/v1', () => {
    const draft = {
      schemaVersion: CIP_API_ENVELOPE_SCHEMA,
      apiVersion: 'v1' as const,
      legalReviewState: 'RESEARCH_REQUIRED' as const,
      requestId: 'req_domain',
      generatedAtUtc: FIXTURE_NOW,
      layer: null,
      state: CIP_API_STATE_NOT_APPLICABLE,
      query: Object.freeze({ asOfUtc: null, readMode: null }),
      pagination: null,
      data: Object.freeze({ x: 1 }),
      error: null,
    };
    const digest = computeCipApiEnvelopeDigest(draft);
    const jsonBytes = Buffer.from(JSON.stringify(draft), 'utf8');
    const other = civicDomainDigest('sunrey/civic/claim/v1', jsonBytes);
    assert.notEqual(digest, other);
    assert.equal(digest, civicRecordDigest(CIP_API_ENVELOPE_HASH_DOMAIN, draft));
  });

  it('rejects I4 forbidden ranking fields in data payloads', () => {
    assert.throws(
      () =>
        sealCipApiSuccessEnvelope({
          requestId: 'req_i4',
          generatedAtUtc: FIXTURE_NOW,
          state: CIP_API_STATE_NOT_APPLICABLE,
          data: Object.freeze({ countryRank: 1 }),
        }),
      /I4: forbidden field/,
    );
    assert.throws(() => assertCipApiPayloadI4Safe({ civicScore: '1' }), /civicScore/);
  });

  it('round-trips list cursors and validates asOf / readMode query params', () => {
    const encoded = encodeCipListCursor({ anchor: 'subj_1', tieBreaker: 'lens_a' });
    const decoded = decodeCipListCursor(encoded);
    assert.equal(decoded.anchor, 'subj_1');
    assert.equal(decoded.tieBreaker, 'lens_a');
    assert.equal(parseCipApiAsOfParam('2026-06-15T12:00:00.000Z'), FIXTURE_NOW);
    assert.equal(parseCipApiReadModeParam('asKnown'), 'asKnown');
    assert.throws(() => parseCipApiReadModeParam('asOfNow'), /INVALID_READ_MODE/);
    assert.throws(() => decodeCipListCursor('not-base64'), /INVALID_CURSOR/);
  });

  it('formats and parses Q32 API decimal strings', () => {
    const oneHalf = 1n << 31n;
    assert.equal(formatQ32Api(oneHalf), oneHalf.toString(10));
    assert.equal(parseQ32Api(oneHalf.toString(10)), oneHalf);
    assert.throws(() => parseQ32Api('1.5'), /INVALID_Q32/);
  });

  it('matches weak ETags and maps errors to HTTP status', () => {
    const digest = 'a'.repeat(64);
    const etag = cipApiWeakEtag(digest);
    assert.equal(parseCipApiIfNoneMatch(etag), digest);
    assert.equal(cipApiEnvelopeNotModified(digest, etag), true);
    assert.equal(cipApiEnvelopeNotModified(digest, null), false);
    const err = cipApiError({
      errorCode: 'STALE_AS_OF',
      category: 'PRECONDITION',
      message: 'snapshot stale',
      retryable: false,
    });
    assert.equal(httpStatusForCipApiError(err), 412);
  });

  it('seals error envelopes with null data and stable digest', () => {
    const failure = sealCipApiErrorEnvelope({
      requestId: 'req_err',
      generatedAtUtc: FIXTURE_NOW,
      state: CIP_API_STATE_NOT_APPLICABLE,
      error: cipApiError({
        errorCode: 'NOT_FOUND',
        category: 'NOT_FOUND',
        message: 'missing',
        retryable: false,
      }),
    });
    assert.equal(failure.data, null);
    assert.ok(failure.error);
    assertCipApiEnvelopeShape(failure);
  });
});