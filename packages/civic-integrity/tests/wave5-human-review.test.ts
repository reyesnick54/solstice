import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { capabilitiesForStaffRoles } from '@solstice/identity';
import { FrozenClock } from '@solstice/config';
import { EvidenceVault } from '@solstice/evidence';
import { abstainFromProposal } from '../src/claim-engine/abstain.ts';
import {
  completeReviewTask,
  createReviewQueueStore,
  escalateDueReviewTasks,
  finalizeAbstainedPromotion,
  recordPromotionApproval,
  replayReviewQueue,
  reviewActionDigest,
  reviewTaskDigest,
  type CivicReviewCuratorPrincipal,
} from '../src/claim-engine/review/index.ts';
import { routeEngineUnresolvedToReview } from '../src/claim-engine/route.ts';
import { claimId, createProposedClaim, type Claim } from '../src/status/status.ts';
import { CIP_REVIEW_DEFAULT_SLA_MS } from '../src/claim-engine/review/sla.ts';

const T0 = asUtcInstant('2026-08-20T12:00:00.000Z');
const T1 = asUtcInstant('2026-08-23T13:00:00.000Z');

function curator(operatorId: string): CivicReviewCuratorPrincipal {
  return Object.freeze({
    operatorId,
    capabilities: capabilitiesForStaffRoles(['COMPLIANCE_ANALYST']),
  });
}

function memoryEvidence() {
  const vault = new EvidenceVault(new FrozenClock(T0));
  const sealed: unknown[] = [];
  return Object.freeze({
    vault,
    port: Object.freeze({
      seal: (_kind: string, payload: unknown) => {
        const record = vault.seal('cip.review.fixture', payload);
        sealed.push(payload);
        return Object.freeze({
          evidenceId: record.evidenceId,
          payloadSha256: record.payloadSha256,
        });
      },
    }),
    sealed,
  });
}

describe('Wave 5 — claim engine human review routing', () => {
  it('promotes ABSTAINED to PROPOSED after two distinct curators (HUMAN proposer)', () => {
    const evidence = memoryEvidence();
    const id = claimId('civic.claim.wave5.promote.001');
    const proposed = createProposedClaim({ claimId: id, recordedAt: T0 }) as Claim & {
      readonly status: 'PROPOSED';
    };
    const abstained = abstainFromProposal({
      store: createReviewQueueStore(),
      taskId: 'review.task.promote.001',
      claim: proposed,
      recordedAtUtc: T0,
      evidence: evidence.port,
    });
    assert.equal(abstained.ok, true);
    if (!abstained.ok) {
      return;
    }
    const claim = abstained.value.claim;
    let store = abstained.value.store;
    const proposer = 'ai.proposer.fixture';
    const first = recordPromotionApproval({
      store,
      taskId: 'review.task.promote.001',
      claim,
      curator: curator('curator.alpha'),
      reasonCode: 'PROMOTION_PRIMARY_APPROVAL',
      recordedAtUtc: T0,
      evidence: evidence.port,
      proposerOperatorId: proposer,
    });
    assert.equal(first.ok, true);
    store = first.ok ? first.store : store;
    const second = recordPromotionApproval({
      store,
      taskId: 'review.task.promote.001',
      claim,
      curator: curator('curator.beta'),
      reasonCode: 'PROMOTION_SECONDARY_APPROVAL',
      recordedAtUtc: T0,
      evidence: evidence.port,
      proposerOperatorId: proposer,
    });
    assert.equal(second.ok, true);
    store = second.ok ? second.store : store;
    const promoted = finalizeAbstainedPromotion({
      store,
      taskId: 'review.task.promote.001',
      claim,
      recordedAtUtc: T0,
      evidence: evidence.port,
    });
    assert.equal(promoted.ok, true);
    if (promoted.ok) {
      assert.equal(promoted.value.claim.status, 'PROPOSED');
      assert.equal(promoted.value.promotion.proposerRole, 'HUMAN');
    }
  });

  it('rejects self-review on promotion and completion', () => {
    const evidence = memoryEvidence();
    const id = claimId('civic.claim.wave5.self.001');
    const proposed = createProposedClaim({ claimId: id, recordedAt: T0 }) as Claim & {
      readonly status: 'PROPOSED';
    };
    const abstained = abstainFromProposal({
      store: createReviewQueueStore(),
      taskId: 'review.task.self.001',
      claim: proposed,
      recordedAtUtc: T0,
      evidence: evidence.port,
    });
    assert.equal(abstained.ok, true);
    if (!abstained.ok) {
      return;
    }
    const claim = abstained.value.claim;
    const proposer = 'ai.proposer.self';
    const self = recordPromotionApproval({
      store: abstained.value.store,
      taskId: 'review.task.self.001',
      claim,
      curator: curator(proposer),
      reasonCode: 'PROMOTION_PRIMARY_APPROVAL',
      recordedAtUtc: T0,
      evidence: evidence.port,
      proposerOperatorId: proposer,
    });
    assert.equal(self.ok, false);
    if (!self.ok) {
      assert.equal(self.code, 'SELF_REVIEW');
    }
  });

  it('escalates tasks when SLA timers elapse', () => {
    const evidence = memoryEvidence();
    let store = createReviewQueueStore();
    const routed = routeEngineUnresolvedToReview({
      store,
      taskId: 'review.task.sla.001',
      claimId: null,
      openedAtUtc: T0,
      evidence: evidence.port,
      reason: Object.freeze({ kind: 'QUARANTINE_CLEARANCE', reasonCode: 'QUARANTINE_REQUIRES_HUMAN', snapshotId: 'snap.quarantine.001' }),
    });
    store = routed.store;
    const task = store.tasks.get('review.task.sla.001');
    assert.ok(task);
    assert.equal(task?.status, 'OPEN');
    const dueMs = Date.parse(task!.dueAtUtc) - Date.parse(T0);
    assert.equal(dueMs, CIP_REVIEW_DEFAULT_SLA_MS);
    const escalated = escalateDueReviewTasks(store, T1, evidence.port);
    assert.equal(escalated.escalated.length, 1);
    assert.equal(escalated.escalated[0]?.status, 'ESCALATED');
  });

  it('records work items without any civic score field (I1)', () => {
    const evidence = memoryEvidence();
    let store = createReviewQueueStore();
    store = routeEngineUnresolvedToReview({
      store,
      taskId: 'review.task.work.001',
      claimId: null,
      openedAtUtc: T0,
      evidence: evidence.port,
      reason: Object.freeze({ kind: 'MALFORMED_EXTRACTION', reasonCode: 'MALFORMED_CITATION' }),
    }).store;
    const done = completeReviewTask({
      store,
      taskId: 'review.task.work.001',
      curator: curator('curator.gamma'),
      reasonCode: 'DISMISS_NO_ACTION',
      sizeClass: 'M',
      recordedAtUtc: T0,
      evidence: evidence.port,
    });
    assert.equal(done.workItem.schemaVersion, 'cip.review_work_item.v1');
    const keys = Object.keys(done.workItem).sort();
    assert.equal(keys.some((k) => /score/i.test(k)), false);
    assert.deepEqual(keys, [
      'completedAtUtc',
      'legalReviewState',
      'reviewerPseudonym',
      'schemaVersion',
      'sizeClass',
      'taskId',
      'taskType',
    ]);
  });

  it('replay yields identical review queue digests', () => {
    const evidenceA = memoryEvidence();
    const evidenceB = memoryEvidence();
    const steps = Object.freeze([
      {
        kind: 'enqueue' as const,
        input: {
          taskId: 'review.task.replay.001',
          taskType: 'CONTRADICTION' as const,
          reasonCode: 'CONTRADICTING_EVIDENCE' as const,
          openedAtUtc: T0,
        },
      },
      { kind: 'escalate' as const, nowUtc: T1 },
    ]);
    const left = replayReviewQueue(steps, evidenceA.port);
    const right = replayReviewQueue(steps, evidenceB.port);
    const digestTasks = (s: typeof left) =>
      [...s.tasks.values()].map((t) => reviewTaskDigest(t)).sort().join('|');
    const digestActions = (s: typeof left) =>
      [...s.actions].map((a) => reviewActionDigest(a)).sort().join('|');
    assert.equal(digestTasks(left), digestTasks(right));
    assert.equal(digestActions(left), digestActions(right));
  });
});