/**
 * Simulation event log projected from the Wave 4–8 fixture records (P9.7). Records that have no
 * fixture source yet (rebuttal, challenge, SkyRey epoch and voucher rows) are synthetic and labelled
 * by the SIMULATION_FIXTURE data state.
 */

import { createHash } from 'node:crypto';

import { asUtcInstant } from '@solstice/domain';

import { compareCodeUnits } from '../../verification/fixed.ts';
import { loadIntegrityFixtureCatalog } from '../../integrity-read/fixture-catalog.ts';
import { releaseCount } from '../../privacy/dp.ts';
import { SkyReyDpBudgetLedger } from '../../privacy/dp-budget.ts';
import { SKYREY_VERIFICATION_PARAMS_TESTNET_V1 } from '../../verification/params.ts';
import { CivicEventLog, type CivicCanonicalRecordEvent } from './civic-event-stream.ts';

function digest(label: string): string {
  return createHash('sha256').update(label).digest('hex');
}

export async function buildSimulationCivicEventLog(): Promise<CivicEventLog> {
  const catalog = await loadIntegrityFixtureCatalog();
  const rows: CivicCanonicalRecordEvent[] = [];

  for (const batch of catalog.claimPipeline.evidence.anchoredBatches) {
    rows.push({
      channel: 'civicEvidenceBatchAnchored',
      recordedAtUtc: batch.anchoredAtUtc,
      payload: { batchId: batch.batchId, batchRoot: batch.batchRoot, schemaId: batch.schemaId },
      anchorRefs: [{ txId: 'simulation.fixture', batchRoot: batch.batchRoot }],
    });
  }

  const seenClaims = new Set<string>();
  for (const record of catalog.claimPipeline.records) {
    if (seenClaims.has(record.claimId)) {
      continue;
    }
    seenClaims.add(record.claimId);
    rows.push({
      channel: 'civicClaimProposed',
      recordedAtUtc: record.recordedAtUtc,
      payload: { claimId: record.claimId, subjectId: record.subjectId, recordDigest: record.recordDigest },
    });
  }
  const firstClaim = catalog.claimPipeline.records[0];
  const claimId = firstClaim?.claimId ?? catalog.wireGateClaimId;
  const subjectId = firstClaim?.subjectId ?? 'subject.fixture';

  rows.push({
    channel: 'civicClaimStatusChanged',
    recordedAtUtc: '2026-06-20T00:00:00.000Z',
    payload: { claimId, fromStatus: 'PROPOSED', toStatus: 'UNDER_VERIFICATION', gateDecisionDigest: null },
  });
  rows.push({
    channel: 'civicRebuttalFiled',
    recordedAtUtc: '2026-06-21T00:00:00.000Z',
    payload: { rebuttalId: 'rebuttal.fixture.1', claimId, subjectId, reasonCode: 'MISSING_CONTEXT' },
  });
  rows.push({
    channel: 'civicChallengeFiled',
    recordedAtUtc: '2026-06-21T06:00:00.000Z',
    payload: { challengeId: 'challenge.fixture.1', claimId, bondDigest: digest('fixture.bond.1') },
  });

  const epochId = '2026-W26';
  rows.push({
    channel: 'verificationEpochOpened',
    recordedAtUtc: '2026-06-22T00:00:00.000Z',
    payload: { epochId, parameterSetVersion: SKYREY_VERIFICATION_PARAMS_TESTNET_V1.parameterSetVersion },
  });
  // Verifier activity is published only as a DP-protected count (Wave 7 discrete Laplace, budget ledger).
  const ledger = new SkyReyDpBudgetLedger();
  const revealed = releaseCount({
    ledger,
    scope: { datasetId: 'cip.verification.epoch_counts', purposeId: 'cip.public.event_stream', epochId },
    releaseId: `events:${epochId}`,
    cellKey: 'revealedBallots',
    trueCount: 37n,
    epsilon: { num: 1n, den: 2n },
    epochSeed: Buffer.from(digest(`dp-seed:${epochId}`), 'hex'),
    releasedAtUtc: asUtcInstant('2026-06-28T23:59:59.000Z'),
  });
  if (!revealed.ok) {
    throw new Error(`fixture DP release refused: ${revealed.code}`);
  }
  rows.push({
    channel: 'verificationEpochClosed',
    recordedAtUtc: '2026-06-28T23:59:59.000Z',
    payload: {
      epochId,
      revealedBallots: revealed.release.noisyCount,
      revealedBallotsSuppressed: revealed.release.suppressed,
      dpReleaseDigest: revealed.release.recordDigest,
    },
  });
  rows.push({
    channel: 'verificationEpochRootAnchored',
    recordedAtUtc: '2026-06-29T00:00:00.000Z',
    payload: { epochId, epochRoot: digest(`epoch-root:${epochId}`) },
    anchorRefs: [{ txId: 'simulation.fixture' }],
  });

  rows.push({
    channel: 'skyreyEpochEmitted',
    recordedAtUtc: '2026-06-29T01:00:00.000Z',
    payload: { epoch: '26', emittedMinor: '3000000', capMinor: '10000000', parameterSetVersion: 'skyrey.wise.testnet.fixture' },
  });
  rows.push({
    channel: 'skyreySettlementRootAnchored',
    recordedAtUtc: '2026-06-29T01:00:00.000Z',
    payload: { epoch: '26', settlementRoot: digest('settlement-root:26') },
    anchorRefs: [{ txId: 'simulation.fixture' }],
  });
  rows.push({
    channel: 'skyreyVoucherRedeemed',
    recordedAtUtc: '2026-06-30T00:00:00.000Z',
    payload: { epochId: '26', serialDigest: digest('voucher-serial:fixture'), denominationMinor: '1024' },
  });

  for (const decision of catalog.measureSnapshot.boardDecisions) {
    rows.push({
      channel: 'measureBoardDecisionAnchored',
      recordedAtUtc: decision.recordedAt,
      payload: { decisionId: decision.decisionId, lensVersion: decision.lensVersion, methodDigest: decision.methodDigest },
    });
  }
  for (const lens of catalog.measureSnapshot.lensVersions) {
    rows.push({
      channel: 'measureLensVersionAnchored',
      recordedAtUtc: lens.recordedAt,
      payload: {
        lensId: lens.lensId,
        lensVersion: lens.lensVersion,
        specDigest: lens.specDigest,
        methodDigest: lens.methodDigest,
        status: lens.status,
      },
    });
  }

  rows.sort((a, b) => {
    const t = compareCodeUnits(a.recordedAtUtc, b.recordedAtUtc);
    return t !== 0 ? t : compareCodeUnits(a.channel, b.channel);
  });
  const log = new CivicEventLog({ dataState: 'SIMULATION_FIXTURE', networkState: 'simulation' });
  for (const row of rows) {
    log.append(row);
  }
  return log;
}

let simulationLog: Promise<CivicEventLog> | null = null;

/** Shared simulation log for the platform API route. */
export function simulationCivicEventLog(): Promise<CivicEventLog> {
  simulationLog ??= buildSimulationCivicEventLog();
  return simulationLog;
}
