import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { brandAs, type UtcInstant } from '@solstice/domain';

import { intakeProposedClaim } from './propose-intake.ts';
import { fileInstitutionalRebuttal } from './rebuttal.ts';
import { fileThirdPartyChallenge } from './challenge.ts';
import { presentClaimDossier } from './dossier.ts';
import { CIVIC_THIRD_PARTY_CHALLENGE_BOND_MINOR_UNITS } from './params.ts';
import type {
  ChallengeBondPort,
  InstitutionalAuthPort,
  SubjectNotificationPort,
} from './ports.ts';

const T0 = brandAs<string, 'UtcInstant'>('2026-01-15T12:00:00.000Z');
const T1 = brandAs<string, 'UtcInstant'>('2026-01-16T09:00:00.000Z');

const SNAPSHOT_DIGEST = 'a'.repeat(64);
const citation = Object.freeze({
  kind: 'CANONICAL_BYTE_SPAN' as const,
  snapshotDigest: SNAPSHOT_DIGEST,
  byteSpan: Object.freeze({ offset: 0n, length: 32n }),
});

describe('CIP claim engine due process (Wave 5)', () => {
  it('notifies the subject when a proposal is created and accepts a free institutional rebuttal', () => {
    const notices: string[] = [];
    const notifications: SubjectNotificationPort = {
      notifyProposalCreated: (n) => {
        notices.push(n.claimId);
      },
    };
    const intake = intakeProposedClaim(
      {
        claimId: 'civic.claim.due-process.001',
        subjectKind: 'INSTITUTION',
        subjectId: 'inst.alpina.finance.ministry',
        contentHash: 'b'.repeat(64),
        proposedAt: T0,
        proposerRole: 'AI_ASSISTANT',
      },
      notifications,
    );
    assert.equal(intake.ok, true);
    if (!intake.ok) {
      return;
    }
    assert.deepEqual(notices, ['civic.claim.due-process.001']);

    const corroboratedClaim = Object.freeze({
      claimId: intake.value.context.claim.claimId,
      status: 'CORROBORATED' as const,
      statusHistory: Object.freeze([
        ...intake.value.context.claim.statusHistory,
        Object.freeze({
          status: 'CORROBORATED' as const,
          recordedAt: T0,
          gateDecisionRef: null,
        }),
      ]),
    });
    const dossier = Object.freeze({
      context: Object.freeze({
        ...intake.value.context,
        claim: corroboratedClaim,
      }),
      rebuttals: Object.freeze([]),
      thirdPartyChallenges: Object.freeze([]),
    });
    const auth: InstitutionalAuthPort = {
      verifyInstitutionalChannel: (proof) => proof.subjectId === 'inst.alpina.finance.ministry',
    };
    const filed = fileInstitutionalRebuttal({
      rebuttalId: 'civic.rebuttal.001',
      dossier,
      subjectId: 'inst.alpina.finance.ministry',
      statementUtf8: new TextEncoder().encode('Institutional reply on the record.'),
      citations: [citation],
      filedAtUtc: T1,
      auth,
      authProof: {
        subjectId: 'inst.alpina.finance.ministry',
        channelId: 'institutional.simulated',
        authenticatedAt: T1,
      },
    });
    assert.equal(filed.ok, true);
    if (!filed.ok) {
      return;
    }
    assert.equal(filed.value.claim.status, 'CHALLENGED');
    assert.equal(filed.value.event.rebuttalAnchorDigest.length, 64);
  });

  it('rejects a rebuttal without citations', () => {
    const dossier = Object.freeze({
      context: Object.freeze({
        claim: Object.freeze({
          claimId: brandAs<string, 'CipClaimId'>('civic.claim.due-process.002'),
          status: 'CORROBORATED' as const,
          statusHistory: Object.freeze([
            Object.freeze({ status: 'CORROBORATED' as const, recordedAt: T0, gateDecisionRef: null }),
          ]),
        }),
        subjectKind: 'INSTITUTION' as const,
        subjectId: 'inst.borealis.audit',
        proposalRecordedAt: T0,
      }),
      rebuttals: Object.freeze([]),
      thirdPartyChallenges: Object.freeze([]),
    });
    const result = fileInstitutionalRebuttal({
      rebuttalId: 'civic.rebuttal.empty',
      dossier,
      subjectId: 'inst.borealis.audit',
      statementUtf8: new TextEncoder().encode('no spans'),
      citations: [],
      filedAtUtc: T1,
      auth: { verifyInstitutionalChannel: () => true },
      authProof: {
        subjectId: 'inst.borealis.audit',
        channelId: 'sim',
        authenticatedAt: T1,
      },
    });
    assert.equal(result.ok, false);
    if (result.ok) {
      return;
    }
    assert.equal(result.error.code, 'MISSING_CITATIONS');
  });

  it('rejects a third-party challenge without a bond', () => {
    const dossier = Object.freeze({
      context: Object.freeze({
        claim: Object.freeze({
          claimId: brandAs<string, 'CipClaimId'>('civic.claim.due-process.003'),
          status: 'OPEN' as const,
          statusHistory: Object.freeze([
            Object.freeze({ status: 'OPEN' as const, recordedAt: T0, gateDecisionRef: null }),
          ]),
        }),
        subjectKind: 'JURISDICTION' as const,
        subjectId: 'jur.coralense',
        proposalRecordedAt: T0,
      }),
      rebuttals: Object.freeze([]),
      thirdPartyChallenges: Object.freeze([]),
    });
    const bonds: ChallengeBondPort = { requireLockedBond: () => false };
    const result = fileThirdPartyChallenge({
      challengeId: 'civic.challenge.001',
      dossier,
      challengerMemberId: 'member.sim.001',
      citations: [citation],
      filedAtUtc: T1,
      bondLockId: 'lock.missing',
      bonds,
    });
    assert.equal(result.ok, false);
    if (result.ok) {
      return;
    }
    assert.equal(result.error.code, 'MISSING_BOND');
  });

  it('presents rebuttals on the claim dossier', () => {
    const rebuttal = Object.freeze({
      rebuttalId: 'civic.rebuttal.visible',
      claimId: 'civic.claim.due-process.004',
      subjectKind: 'PUBLIC_AUTHORITY' as const,
      subjectId: 'auth.alpina',
      rebuttalAnchorDigest: 'c'.repeat(64),
      citations: Object.freeze([citation]),
      filedAtUtc: T1,
    });
    const dossier = presentClaimDossier(
      Object.freeze({
        context: Object.freeze({
          claim: Object.freeze({
            claimId: brandAs<string, 'CipClaimId'>('civic.claim.due-process.004'),
            status: 'CHALLENGED' as const,
            statusHistory: Object.freeze([
              Object.freeze({ status: 'CHALLENGED' as const, recordedAt: T1, gateDecisionRef: null }),
            ]),
          }),
          subjectKind: 'PUBLIC_AUTHORITY' as const,
          subjectId: 'auth.alpina',
          proposalRecordedAt: T0,
        }),
        rebuttals: Object.freeze([rebuttal]),
        thirdPartyChallenges: Object.freeze([]),
      }),
    );
    assert.equal(dossier.rebuttals.length, 1);
    assert.equal(dossier.rebuttals[0]!.rebuttalId, 'civic.rebuttal.visible');
    assert.equal(dossier.rebuttals[0]!.citations.length, 1);
  });

  it('uses the fixed challenge bond constant', () => {
    assert.equal(CIVIC_THIRD_PARTY_CHALLENGE_BOND_MINOR_UNITS, 50_000n);
  });

  it('accepts a challenge when the fixed bond is locked in escrow', () => {
    const bonds: ChallengeBondPort = {
      requireLockedBond: (proof) =>
        proof.lockPurpose === 'ESCROW' &&
        proof.amountMinor === CIVIC_THIRD_PARTY_CHALLENGE_BOND_MINOR_UNITS &&
        proof.lockId === 'cip.challenge.bond.fixture.001',
    };
    const dossier = Object.freeze({
      context: Object.freeze({
        claim: Object.freeze({
          claimId: brandAs<string, 'CipClaimId'>('civic.claim.due-process.005'),
          status: 'OPEN' as const,
          statusHistory: Object.freeze([
            Object.freeze({ status: 'OPEN' as const, recordedAt: T0, gateDecisionRef: null }),
          ]),
        }),
        subjectKind: 'INSTITUTION' as const,
        subjectId: 'inst.alpina',
        proposalRecordedAt: T0,
      }),
      rebuttals: Object.freeze([]),
      thirdPartyChallenges: Object.freeze([]),
    });
    const filed = fileThirdPartyChallenge({
      challengeId: 'civic.challenge.bond.ok',
      dossier,
      challengerMemberId: 'member.sim.002',
      citations: [citation],
      filedAtUtc: T1,
      bondLockId: 'cip.challenge.bond.fixture.001',
      bonds,
    });
    assert.equal(filed.ok, true);
    if (filed.ok) {
      assert.equal(filed.value.dossier.thirdPartyChallenges[0]!.bondAmountMinor, 50_000n);
    }
  });
});