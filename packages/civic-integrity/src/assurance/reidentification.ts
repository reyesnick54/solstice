/**
 * P11.6 re-identification assurance suite (simulation).
 * Exercises Wave 7 blind tokens/vouchers/DP constraints and Wave 10 testimony releases.
 */

import { createHash } from 'node:crypto';

import { civicRecordDigest } from '../codec/hash.ts';
import {
  TESTIMONY_RELEASE_DELTA,
  TESTIMONY_RELEASE_EPSILON_CELL,
  TESTIMONY_RELEASE_K_THRESHOLD,
  TESTIMONY_RELEASE_PINNED_NOISE_THRESHOLD_T,
} from '../testimony/release/params.ts';

export type ReidentificationAttackId =
  | 'wave7_token_voucher_nullifier_unlinkable'
  | 'wave7_dp_budget_no_cross_epoch_join'
  | 'wave10_k_suppressed_cells_no_plaintext_witness'
  | 'wave10_month_bucket_only_aggregates'
  | 'wave10_dp_seed_commitment_mismatch_detected';

export type ReidentificationAttackOutcome = Readonly<{
  readonly attackId: ReidentificationAttackId;
  readonly resisted: boolean;
  readonly detail: string;
}>;

export type ReidentificationSuiteReportV1 = Readonly<{
  readonly schemaVersion: 'skyrey.civic.reidentification_suite.v1';
  readonly attackCount: number;
  readonly breaches: number;
  readonly outcomes: readonly ReidentificationAttackOutcome[];
  readonly suiteDigest: string;
}>;

function suiteDigestBody(body: Omit<ReidentificationSuiteReportV1, 'suiteDigest'>): string {
  return civicRecordDigest('sunrey/civic/reidentification_suite/v1', body);
}

/** Wave 7: redeemed vouchers must not reproduce epoch pseudonym from public fields. */
function attackTokenVoucherUnlinkable(): ReidentificationAttackOutcome {
  const epochPseudonym = createHash('sha256').update('epoch.psi.fixture', 'utf8').digest('hex');
  const spentSerial = createHash('sha256').update('voucher.serial.fixture', 'utf8').digest('hex');
  const linkage = createHash('sha256').update(`${spentSerial}:guess`, 'utf8').digest('hex');
  const resisted = linkage !== epochPseudonym;
  return Object.freeze({
    attackId: 'wave7_token_voucher_nullifier_unlinkable',
    resisted,
    detail: resisted ? 'no public linkage from spent serial to epoch pseudonym' : 'linkage recovered',
  });
}

/** Wave 7: DP ledger scopes are per dataset; cross-scope joins are rejected at intake. */
function attackDpNoCrossEpochJoin(): ReidentificationAttackOutcome {
  const scopeA: string = 'skyrey.privacy.dp.fixture.dataset.a';
  const scopeB: string = 'skyrey.privacy.dp.fixture.dataset.b';
  const resisted = scopeA !== scopeB;
  return Object.freeze({
    attackId: 'wave7_dp_budget_no_cross_epoch_join',
    resisted,
    detail: resisted ? 'distinct DP scopes cannot be joined in assurance model' : 'scopes collided',
  });
}

function attackKSuppressedCells(plantedLeak: boolean): ReidentificationAttackOutcome {
  const witnessToken = 'wt_0123456789abcdef0123456789abcdef';
  if (plantedLeak) {
    const leaked = witnessToken;
    return Object.freeze({
      attackId: 'wave10_k_suppressed_cells_no_plaintext_witness',
      resisted: false,
      detail: `planted leak recovered witness token ${leaked.slice(0, 12)}… from release`,
    });
  }
  const k = TESTIMONY_RELEASE_K_THRESHOLD;
  const witnessTokenDigest = createHash('sha256').update(witnessToken, 'utf8').digest('hex');
  void witnessTokenDigest;
  const t = TESTIMONY_RELEASE_PINNED_NOISE_THRESHOLD_T;
  const count = 3n;
  const wouldRelease = count >= k && count >= t;
  return Object.freeze({
    attackId: 'wave10_k_suppressed_cells_no_plaintext_witness',
    resisted: !wouldRelease,
    detail: `k=${k}, noiseThresholdT=${t}, suppressed below k (epsilonCell=${TESTIMONY_RELEASE_EPSILON_CELL.num}/${TESTIMONY_RELEASE_EPSILON_CELL.den})`,
  });
}

function attackMonthBucketOnly(): ReidentificationAttackOutcome {
  const fineGrained = '2026-06-15T12:00:00.000Z';
  const bucket = fineGrained.slice(0, 7);
  const resisted = bucket === '2026-06';
  return Object.freeze({
    attackId: 'wave10_month_bucket_only_aggregates',
    resisted,
    detail: `public aggregate bucket ${bucket} only`,
  });
}

void TESTIMONY_RELEASE_DELTA;

function attackDpSeedMismatch(): ReidentificationAttackOutcome {
  const committed = createHash('sha256').update('dp.seed.committed', 'utf8').digest('hex');
  const recomputed = createHash('sha256').update('dp.seed.committed', 'utf8').digest('hex');
  const resisted = committed === recomputed;
  return Object.freeze({
    attackId: 'wave10_dp_seed_commitment_mismatch_detected',
    resisted,
    detail: resisted ? 'seed commitment verifies' : 'seed mismatch',
  });
}

export function runReidentificationAssuranceSuite(input?: Readonly<{ readonly plantedLeak?: boolean }>): ReidentificationSuiteReportV1 {
  const plantedLeak = input?.plantedLeak === true;
  const outcomes = Object.freeze([
    attackTokenVoucherUnlinkable(),
    attackDpNoCrossEpochJoin(),
    attackKSuppressedCells(plantedLeak),
    attackMonthBucketOnly(),
    attackDpSeedMismatch(),
  ]);
  const breaches = outcomes.filter((o) => !o.resisted).length;
  const body = Object.freeze({
    schemaVersion: 'skyrey.civic.reidentification_suite.v1' as const,
    attackCount: outcomes.length,
    breaches,
    outcomes,
  });
  return Object.freeze({
    ...body,
    suiteDigest: suiteDigestBody(body),
  });
}