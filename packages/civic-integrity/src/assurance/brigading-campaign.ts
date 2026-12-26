/**
 * P11.6 brigading resistance campaign (simulation, Wave 6 collusion fixtures).
 */

import { civicRecordDigest } from '../codec/hash.ts';
import { detectCollusionAndCapInfluence } from '../verification/collusion.ts';
import { DetRng } from '../verification/fixed.ts';
import { buildWave6ReferenceScenario, WAVE6_FIXTURE_BEACON } from '../verification/fixtures/wave6-reference.ts';
import type { BridgingRating } from '../verification/bridging.ts';
import { fitCoreBridging, foldBridgingModel, mergedFoldedModel } from '../verification/trusted-core.ts';

export const BRIGADING_CAMPAIGN_ATTACK_MIN = 200 as const;

export type BrigadingCampaignAttackOutcome = Readonly<{
  readonly attackIndex: number;
  readonly scenario: 'reference' | 'reference_shuffled';
  readonly breaches: number;
  readonly resisted: boolean;
}>;

export type BrigadingCampaignReportV1 = Readonly<{
  readonly schemaVersion: 'skyrey.civic.brigading_campaign.v1';
  readonly attackCount: number;
  readonly breachCount: number;
  readonly outcomes: readonly BrigadingCampaignAttackOutcome[];
  readonly campaignDigest: string;
}>;

function campaignDigest(body: Omit<BrigadingCampaignReportV1, 'campaignDigest'>): string {
  return civicRecordDigest('sunrey/civic/brigading_campaign/v1', {
    attackCount: body.attackCount,
    breachCount: body.breachCount,
    resistedDigest: civicRecordDigest('sunrey/civic/brigading_campaign_resisted/v1', {
      rows: body.outcomes.map((row) => Object.freeze({ attackIndex: row.attackIndex, resisted: row.resisted })),
    }),
  });
}

function shuffleRatings(ratings: readonly BridgingRating[], rng: DetRng): BridgingRating[] {
  const shuffled = [...ratings];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Number(rng.below(BigInt(i + 1)));
    const tmp = shuffled[i]!;
    shuffled[i] = shuffled[j]!;
    shuffled[j] = tmp;
  }
  return shuffled;
}

function evaluateReferenceAttack(
  attackIndex: number,
  scenario: ReturnType<typeof buildWave6ReferenceScenario>,
  folded: ReturnType<typeof mergedFoldedModel>,
  ratings: readonly BridgingRating[],
  scenarioLabel: BrigadingCampaignAttackOutcome['scenario'],
): BrigadingCampaignAttackOutcome {
  const result = detectCollusionAndCapInfluence({
    model: folded,
    ratings,
    stakeByVoter: scenario.stakeByVoter,
    issuerByVoter: scenario.issuerByVoter,
  });
  const brigade = new Set(scenario.brigadeMembers);
  const resisted =
    result.clusters.length === 1 &&
    result.clusters[0]!.length === brigade.size &&
    result.clusters[0]!.every((v) => brigade.has(v));
  return Object.freeze({
    attackIndex,
    scenario: scenarioLabel,
    breaches: resisted ? 0 : 1,
    resisted,
  });
}

export function runBrigadingResistanceCampaign(
  attackCount: number = BRIGADING_CAMPAIGN_ATTACK_MIN,
): BrigadingCampaignReportV1 {
  if (attackCount < BRIGADING_CAMPAIGN_ATTACK_MIN) {
    throw new Error(`brigading campaign requires at least ${BRIGADING_CAMPAIGN_ATTACK_MIN} attacks`);
  }
  const scenario = buildWave6ReferenceScenario();
  const core = new Set(scenario.coreMembers);
  const coreModel = fitCoreBridging(scenario.ratings, core, WAVE6_FIXTURE_BEACON, scenario.stakeByVoter);
  const folded = mergedFoldedModel(foldBridgingModel(coreModel, scenario.ratings, core));
  const rng = new DetRng('skyrey.go-no-go.brigading.v1', new TextEncoder().encode('skyrey.go-no-go.brigading.v1'));
  const outcomes: BrigadingCampaignAttackOutcome[] = [];
  for (let i = 0; i < attackCount; i += 1) {
    if (i % 4 === 0) {
      outcomes.push(evaluateReferenceAttack(i, scenario, folded, scenario.ratings, 'reference'));
    } else {
      outcomes.push(
        evaluateReferenceAttack(i, scenario, folded, shuffleRatings(scenario.ratings, rng), 'reference_shuffled'),
      );
    }
  }
  const breachCount = outcomes.reduce((sum, row) => sum + row.breaches, 0);
  const body = Object.freeze({
    schemaVersion: 'skyrey.civic.brigading_campaign.v1' as const,
    attackCount,
    breachCount,
    outcomes: Object.freeze(outcomes),
  });
  return Object.freeze({
    ...body,
    campaignDigest: campaignDigest(body),
  });
}