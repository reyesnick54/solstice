/**
 * Simulation-only integration harness for ATLAS, PRISM, and NEXUS development.
 * Does not connect to live providers, post ledger journals, or issue Execution Authority.
 */

import { ENVIRONMENT, LIVE_CONNECTIVITY_ENABLED } from '@solstice/config';
import type { EconomicTransactionRecord } from '../lifecycle/transitions.ts';
import { applyEconomicTransition } from '../lifecycle/transitions.ts';
import { FIXTURE_ECONOMIC_INTENT_RECORD, FIXTURE_INSTANT, GOLDEN_HASH_VECTORS } from '../fixtures/vectors.ts';
import { objectCommitmentId } from '../serialization/hash.ts';
import { verifyReplayAdmission } from '../security/replay.ts';

export type HarnessStepResult =
  | { readonly ok: true; readonly step: string; readonly detail: string }
  | { readonly ok: false; readonly step: string; readonly reason: string };

export type HarnessRunReport = {
  readonly profile: 'ATLAS' | 'PRISM' | 'NEXUS';
  readonly steps: readonly HarnessStepResult[];
  readonly transaction: EconomicTransactionRecord;
};

export function assertSimulationOnlyHarness(): void {
  if (ENVIRONMENT !== 'simulation') {
    throw new Error('SFF harness refuses to run outside simulation ENVIRONMENT');
  }
  if (LIVE_CONNECTIVITY_ENABLED) {
    throw new Error('SFF harness refuses to run when LIVE_CONNECTIVITY_ENABLED');
  }
}

export function runSffIntegrationHarness(
  profile: 'ATLAS' | 'PRISM' | 'NEXUS',
  now: string = FIXTURE_INSTANT,
): HarnessRunReport {
  assertSimulationOnlyHarness();
  const steps: HarnessStepResult[] = [];

  for (const vector of GOLDEN_HASH_VECTORS) {
    const computed = objectCommitmentId(vector.domain, vector.record);
    if (computed !== vector.expectedCommitmentId) {
      steps.push({ ok: false, step: 'HASH_VECTOR', reason: `mismatch for ${vector.domain}` });
    } else {
      steps.push({ ok: true, step: 'HASH_VECTOR', detail: vector.domain });
    }
  }

  try {
    verifyReplayAdmission(
      FIXTURE_ECONOMIC_INTENT_RECORD.replay,
      { actorId: FIXTURE_ECONOMIC_INTENT_RECORD.actorId },
      now,
      new Set(),
    );
    steps.push({ ok: true, step: 'REPLAY_ADMISSION', detail: 'first nonce accepted' });
  } catch (error) {
    steps.push({
      ok: false,
      step: 'REPLAY_ADMISSION',
      reason: error instanceof Error ? error.message : 'unknown',
    });
  }

  let transaction: EconomicTransactionRecord = Object.freeze({
    transactionId: `sff_${profile.toLowerCase()}_txn_fixture`,
    state: 'CREATED',
    stateEnteredAt: now,
    irreversibleFinalityAt: null,
    reversalTransactionId: null,
  });

  const path = [
    'VALIDATED',
    'AUTHORIZATION_PENDING',
    'AUTHORIZED',
    'FUNDS_RESERVED',
    'SUBMITTED',
    'PENDING_EXTERNAL_FINALITY',
    'FINALIZED',
    'RECONCILED',
  ] as const;

  for (const state of path) {
    const outcome = applyEconomicTransition(transaction, state, now);
    if (!outcome.applied) {
      steps.push({ ok: false, step: 'LIFECYCLE', reason: `${transaction.state}->${state}: ${outcome.reason}` });
      break;
    }
    transaction = outcome.record;
    steps.push({ ok: true, step: 'LIFECYCLE', detail: state });
  }

  const illegal = applyEconomicTransition(transaction, 'CREATED', now);
  if (illegal.applied) {
    steps.push({ ok: false, step: 'LIFECYCLE_GUARD', reason: 'illegal regression was accepted' });
  } else {
    steps.push({ ok: true, step: 'LIFECYCLE_GUARD', detail: illegal.reason });
  }

  return Object.freeze({
    profile,
    steps: Object.freeze(steps),
    transaction,
  });
}