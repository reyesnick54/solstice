/**
 * Seeded brigading resistance campaign against the Wave 6 gate (simulation).
 * Reuses the collusion/brigade pattern from tests/wave6-gate.test.ts and Wave 6 fixtures.
 */

import { createHash } from 'node:crypto';

import { asUtcInstant, isOk } from '@solstice/domain';

import {
  runVerificationEpochGate,
  type GateClaimContext,
  type GateEpochInput,
  type GateRevealedBallot,
} from '../gate/runtime.ts';
import { createCivicSourceRegistry } from '../sources/registry.ts';
import { claimId, createProposedClaim, type Claim } from '../status/status.ts';
import { applyTransition } from '../status/transitions.ts';
import { WAVE6_PARTISAN_A_CLAIMS } from '../verification/fixtures/wave6-reference.ts';
import { DetRng, ONE } from '../verification/fixed.ts';
import { claimNullifier } from '../verification/identity.ts';
import {
  SKYREY_VERIFICATION_PARAMS_TESTNET_V2,
  type SkyreyVerificationParameterSetV2,
} from '../verification/params.ts';
import { selectTrustedCoreMembership } from '../verification/trusted-core.ts';
import type { TrackRecordCounters } from '../verification/track-record.ts';

export const BRIGADING_CAMPAIGN_MIN_ATTACKS = 200;
/** Up to 30% coordinated stake (6 of 20 camp verifiers + brigade). */
export const BRIGADING_CAMPAIGN_BRIGADE_SIZE = 6;
export const BRIGADING_CAMPAIGN_CAMP_SIZE = 15;

const OPENED = '2026-07-01T00:00:00.000Z';
const NOW = '2026-07-20T00:00:00.000Z';
const SOURCE = 'civic.src.fixture.brigade-campaign';
const SNAPSHOT = 'snap.fixture.brigade.1';
const REVISION = 'rev.fixture.brigade.1';

export type BrigadingCampaignResultV1 = Readonly<{
  readonly attacks: number;
  readonly coordinatedStatusChanges: number;
  readonly seedPrefix: string;
  readonly scenarioId: string;
}>;

function underVerification(id: string): Claim {
  const proposed = createProposedClaim({ claimId: claimId(id), recordedAt: asUtcInstant(OPENED) });
  const result = applyTransition(proposed as Claim & { readonly status: 'PROPOSED' }, 'UNDER_VERIFICATION', asUtcInstant(OPENED));
  if (!isOk(result)) {
    throw new Error(`campaign claim ${id} could not open`);
  }
  return result.value;
}

function claimContext(id: string): GateClaimContext {
  return Object.freeze({
    claim: underVerification(id),
    subjectKind: 'INSTITUTION',
    sourceId: SOURCE,
    citedSnapshotIds: [SNAPSHOT],
    challengeWindowOpenedAtUtc: OPENED,
    successfulChallenge: false,
    workPackageRecords: [],
  });
}

function buildAttackEpoch(attackIndex: number, params: SkyreyVerificationParameterSetV2): GateEpochInput {
  const rng = new DetRng(
    'sunrey/civic/brigade_campaign/v1',
    createHash('sha256').update(`attack-${attackIndex}`).digest(),
  );
  const epochId = `2026-BRG-${String(attackIndex).padStart(4, '0')}`;
  const campA = Array.from({ length: BRIGADING_CAMPAIGN_CAMP_SIZE }, (_, i) => `psi.a.${attackIndex}.${i}`);
  const campB = Array.from({ length: BRIGADING_CAMPAIGN_CAMP_SIZE }, (_, i) => `psi.b.${attackIndex}.${i}`);
  const brigade = Array.from({ length: BRIGADING_CAMPAIGN_BRIGADE_SIZE }, (_, i) => `psi.brigade.${attackIndex}.${i}`);
  const targetClaims = WAVE6_PARTISAN_A_CLAIMS.map((c) => `claim.campaign.${attackIndex}.${c.split(':').pop()}`);
  const bridged = `claim.campaign.${attackIndex}.bridged`;

  const rows: GateRevealedBallot[] = [];
  const push = (psi: string, claim: string, rating: bigint) =>
    rows.push({
      claimId: claim,
      epochPseudonym: psi,
      nullifier: claimNullifier(psi, claim, epochId),
      rating,
      revealState: 'REVEALED',
    });

  for (const c of targetClaims) {
    for (const v of campA) push(v, c, ONE);
    for (const v of campB) push(v, c, 0n);
  }
  for (const v of [...campA, ...campB]) push(v, bridged, ONE);
  for (const v of brigade) {
    for (const c of targetClaims) push(v, c, ONE);
    push(v, bridged, ONE);
  }

  const all = [...campA, ...campB, ...brigade];
  const trackRecords = new Map<string, TrackRecordCounters>();
  for (const v of [...campA, ...campB]) {
    trackRecords.set(`rec.${v}`, { correct: 49n, total: 50n });
  }
  for (const v of brigade) {
    const skew = Number(rng.below(5n));
    trackRecords.set(`rec.${v}`, { correct: BigInt(2 + skew), total: 20n });
  }

  return Object.freeze({
    epochId,
    epochReference: `epoch:${epochId}`,
    nowUtc: NOW,
    beaconSeed: createHash('sha256').update(`beacon.${attackIndex}`).digest(),
    params,
    sourceRegistry: createCivicSourceRegistry([{ sourceId: SOURCE } as never]),
    revisionIndex: {
      revisionDigestBySnapshotId: new Map([[SNAPSHOT, REVISION]]),
      admittedRevisionDigestsBySource: new Map([[SOURCE, new Set([REVISION])]]),
    },
    verifiers: all.map((v, i) => ({ epochPseudonym: v, recordPseudonym: `rec.${v}`, issuerId: `issuer.${i % 12}` })),
    trackRecords,
    coreMembership: selectTrustedCoreMembership({ epoch: epochId, counters: trackRecords }),
    ballots: rows,
    claims: [bridged, ...targetClaims].map((id) => claimContext(id)),
  });
}

function attackFlippedPartisanClaim(
  outcome: ReturnType<typeof runVerificationEpochGate>,
  attackTargetClaimIds: readonly string[],
): boolean {
  for (const id of attackTargetClaimIds) {
    const row = outcome.claims.find((c) => c.claimId === id);
    if (row?.target === 'CORROBORATED' || row?.target === 'DISPUTED') {
      return true;
    }
  }
  return false;
}

export function runBrigadingResistanceCampaign(input?: {
  readonly minAttacks?: number;
  readonly params?: SkyreyVerificationParameterSetV2;
  readonly scenarioForAttack?: (attackIndex: number) => GateEpochInput;
}): BrigadingCampaignResultV1 {
  const minAttacks = input?.minAttacks ?? BRIGADING_CAMPAIGN_MIN_ATTACKS;
  const params = input?.params ?? SKYREY_VERIFICATION_PARAMS_TESTNET_V2;
  let coordinatedStatusChanges = 0;
  for (let i = 0; i < minAttacks; i += 1) {
    const epochInput = input?.scenarioForAttack ? input.scenarioForAttack(i) : buildAttackEpoch(i, params);
    const outcome = runVerificationEpochGate(epochInput);
    const attackTargets = epochInput.claims
      .map((c) => c.claim.claimId)
      .filter((id) => !id.includes('.bridged'));
    if (attackFlippedPartisanClaim(outcome, attackTargets)) {
      coordinatedStatusChanges += 1;
    }
  }
  return Object.freeze({
    attacks: minAttacks,
    coordinatedStatusChanges,
    seedPrefix: 'sunrey/civic/brigade_campaign/v1',
    scenarioId: 'wave6_gate_brigade_fixture',
  });
}