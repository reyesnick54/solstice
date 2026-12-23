import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { brandAs } from '@solstice/domain';

import { intakeProposedClaim } from '../src/claim-engine/propose-intake.ts';
import { handleFileInstitutionalRightOfReply } from '../src/api/right-of-reply.ts';

const T0 = brandAs<string, 'UtcInstant'>('2026-01-15T12:00:00.000Z');
const T1 = brandAs<string, 'UtcInstant'>('2026-01-16T09:00:00.000Z');
const SNAPSHOT_DIGEST = 'a'.repeat(64);
const citation = Object.freeze({
  kind: 'CANONICAL_BYTE_SPAN' as const,
  snapshotDigest: SNAPSHOT_DIGEST,
  byteSpan: Object.freeze({ offset: 0n, length: 32n }),
});

describe('P9.4 wave9 right-of-reply API handler', () => {
  it('files institutional right of reply through the Wave 9 envelope', () => {
    const intake = intakeProposedClaim(
      {
        claimId: 'civic.claim.wave9.ror.001',
        subjectKind: 'INSTITUTION',
        subjectId: 'inst.alpina.finance.ministry',
        contentHash: 'b'.repeat(64),
        proposedAt: T0,
        proposerRole: 'AI_ASSISTANT',
      },
      { notifyProposalCreated: () => undefined },
    );
    assert.equal(intake.ok, true);
    if (!intake.ok) {
      return;
    }
    const dossier = Object.freeze({
      context: Object.freeze({
        ...intake.value.context,
        claim: Object.freeze({
          ...intake.value.context.claim,
          status: 'CORROBORATED' as const,
        }),
      }),
      rebuttals: Object.freeze([]),
      thirdPartyChallenges: Object.freeze([]),
    });
    const handled = handleFileInstitutionalRightOfReply({
      body: {
        rebuttalId: 'civic.rebuttal.wave9.001',
        dossier,
        subjectId: 'inst.alpina.finance.ministry',
        statementUtf8Base64: Buffer.from('Institutional reply on the record.').toString('base64'),
        citations: [citation],
        authProof: {
          subjectId: 'inst.alpina.finance.ministry',
          channelId: 'institutional.simulated',
          authenticatedAt: T1,
        },
      },
      auth: { verifyInstitutionalChannel: (proof) => proof.subjectId === 'inst.alpina.finance.ministry' },
      nowUtc: T1,
    });
    assert.equal(handled.kind, 'ok');
    if (handled.kind !== 'ok') {
      return;
    }
    assert.equal(handled.envelope.ok, true);
    assert.equal(handled.envelope.schema, 'sunrey.civic.wave9_envelope.v1');
    assert.equal(handled.envelope.result.claimId, 'civic.claim.wave9.ror.001');
  });
});