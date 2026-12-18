import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asCustomerId, asUtcInstant } from '@solstice/domain';
import { Money } from '@solstice/money';
import { asIntentId } from '@solstice/permissions';
import { activateCustomer, createTestRuntime } from '../../../../services/accounts/src/test-helpers.ts';
import type { SimulationRuntime } from '../../../../services/accounts/src/runtime.ts';
import { PRODUCT_DEMAND_USD_GB, SOLSTICE_UK } from '../../../../services/accounts/src/catalog.ts';

import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
} from '../ids.ts';
import { REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID } from '../settlement/wave2-path.ts';
import { withDefaultReyBeamOfflinePolicyFacts } from '../policy/offline-transfer-limits.ts';
import {
  REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
  type ReyBeamKernelSettlementDecision,
  type ReyBeamOfflineSettlementContext,
  type ReyBeamOfflineTransferSettlementFacts,
  type ReyBeamOfflineTransferSettlementPorts,
  type ReyBeamRecordedExecutionAuthority,
} from '../settlement/offline-transfer.ts';
import {
  acceptRequestMoneyMessage,
  createRequestMoneyMessage,
  declineRequestMoneyMessage,
  deliverRequestMoneyMessage,
  type ReyBeamMessagingParticipantPolicy,
  type ReyBeamRequestMoneyEvidencePort,
  type ReyBeamRequestMoneyEvidenceSealInput,
  type ReyBeamRequestMoneyMessage,
} from './request-money.ts';

const NOW = asUtcInstant('2026-08-13T15:00:00.000Z');
const EXPIRES = asUtcInstant('2026-12-31T23:59:59.000Z');
const STAMP_KEY = 'reybeam-request-money-test-stamp-key';
const SOVEREIGN_CELL = 'cell-us-west-1';

class InMemoryRequestMoneyEvidence implements ReyBeamRequestMoneyEvidencePort {
  readonly sealed: ReyBeamRequestMoneyEvidenceSealInput[] = [];
  private seq = 0;

  seal(input: ReyBeamRequestMoneyEvidenceSealInput) {
    this.sealed.push(input);
    this.seq += 1;
    return Object.freeze({ evidenceRecordId: `ev_req_money_${this.seq}` });
  }
}

function approvedPolicy(approved: ReadonlySet<string>): ReyBeamMessagingParticipantPolicy {
  return Object.freeze({
    isApprovedSender: ({ recipient_ref: _recipient, sender_ref, sovereign_cell_id }) =>
      sovereign_cell_id === SOVEREIGN_CELL && approved.has(sender_ref),
  });
}

function fixtureMessage(overrides?: Partial<{
  requester_ref: string;
  payer_ref: string;
  expires_at: typeof EXPIRES;
}>): ReyBeamRequestMoneyMessage {
  return createRequestMoneyMessage({
    request_id: 'req_fixture_1',
    requester_ref: overrides?.requester_ref ?? 'hin:alice.offline.v0',
    payer_ref: overrides?.payer_ref ?? 'hin:bob.offline.v0',
    amount: Money.fromMinorUnits(25_00n, 'USD'),
    purpose: 'lunch reimbursement',
    expires_at: overrides?.expires_at ?? EXPIRES,
    sovereign_cell_id: SOVEREIGN_CELL,
    object_id: asReyBeamObjectId('obj_req_money_1'),
    object_key: asReyBeamObjectKey('origin:alice|obj:req_money_1'),
    envelope_digest: asReyBeamEnvelopeDigest('b'.repeat(64)),
    conversation_id: 'conv_req_1',
    created_at: NOW,
  });
}

function settlementContext(actorId: string): ReyBeamOfflineSettlementContext {
  return Object.freeze({
    actorId,
    senderAccountId: 'acct_payer_1',
    recipientAccountId: 'acct_requester_1',
    requestedAt: NOW,
  });
}

function kernelFactsForRuntime(
  runtime: SimulationRuntime,
  actorId: string,
  amount: Money,
): ReyBeamOfflineTransferSettlementFacts {
  const customer = runtime.customers.get(asCustomerId('cust_req_money'));
  if (!customer) {
    throw new Error('expected customer');
  }
  const base = Object.freeze({
    actor: Object.freeze({
      id: actorId,
      capabilities: Object.freeze([REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE]),
    }),
    customer,
    identity: runtime.identity.service.identityFactsFor(actorId),
    jurisdiction: customer.jurisdiction,
    product: PRODUCT_DEMAND_USD_GB,
    legalEntity: SOLSTICE_UK,
    amount,
  });
  return withDefaultReyBeamOfflinePolicyFacts(
    base as Record<string, unknown>,
    amount,
    'dev_request_money_test',
  ) as ReyBeamOfflineTransferSettlementFacts;
}

function createKernelBackedPorts(options?: {
  kernelStatus?: ReyBeamKernelSettlementDecision['status'];
  amount?: Money;
}): {
  ports: ReyBeamOfflineTransferSettlementPorts;
  journalPosts: { count: number };
  submitCalls: { count: number };
  runtime: ReturnType<typeof createTestRuntime>;
  actorId: string;
  facts: ReyBeamOfflineTransferSettlementFacts;
} {
  const amount = options?.amount ?? Money.fromMinorUnits(50_00n, 'USD');
  const runtime = createTestRuntime();
  activateCustomer(runtime, 'cust_req_money');
  const actorId = 'operator_1';
  const journalPosts = { count: 0 };
  const submitCalls = { count: 0 };

  const ports: ReyBeamOfflineTransferSettlementPorts = {
    submitOfflineTransferSettlement: ({ intent, facts: submitFacts }) => {
      submitCalls.count += 1;
      if (options?.kernelStatus && options.kernelStatus !== 'ALLOW') {
        const record = runtime.evidence.seal('KERNEL_DECISION', {
          intentId: intent.id,
          status: options.kernelStatus,
        });
        return Object.freeze({
          status: options.kernelStatus,
          intentId: intent.id,
          actionType: intent.actionType,
          evidenceRecordId: record.evidenceId,
          executionAuthority: null,
        });
      }

      const decision = runtime.kernel.submit(
        {
          id: asIntentId(intent.id),
          actionType: intent.actionType,
          payload: intent.payload,
          idempotencyKey: intent.idempotencyKey,
          actorId: intent.actorId,
          requestedAt: intent.requestedAt,
          purpose: intent.purpose,
        },
        submitFacts as never,
      );

      const authority: ReyBeamRecordedExecutionAuthority | null = decision.executionAuthority
        ? Object.freeze({
            authorityId: decision.executionAuthority.authorityId,
            actionType: decision.executionAuthority.actionType,
            accountId: decision.executionAuthority.accountId,
            intentId: decision.executionAuthority.intentId,
            idempotencyKey: decision.executionAuthority.idempotencyKey,
            amountMinorUnits: decision.executionAuthority.amountMinorUnits,
            amountCurrency: decision.executionAuthority.amountCurrency,
            issuedAt: decision.executionAuthority.issuedAt,
            expiresAt: decision.executionAuthority.expiresAt,
            signature: decision.executionAuthority.signature,
          })
        : null;

      return Object.freeze({
        status: decision.status,
        intentId: decision.intentId,
        actionType: decision.actionType,
        evidenceRecordId: decision.evidenceRecordId,
        executionAuthority: authority,
      });
    },
    verifyExecutionAuthority: ({ authority, intent }) => {
      const verified = runtime.issuer.verify(
        {
          authorityId: authority.authorityId,
          actionType: authority.actionType,
          accountId: authority.accountId,
          intentId: authority.intentId,
          idempotencyKey: authority.idempotencyKey,
          amountMinorUnits: authority.amountMinorUnits,
          amountCurrency: authority.amountCurrency,
          issuedAt: authority.issuedAt,
          expiresAt: authority.expiresAt,
          signature: authority.signature,
        },
        {
          actionType: intent.actionType,
          accountId: authority.accountId,
          intentId: intent.id,
        },
        runtime.clock,
      );
      return verified.ok
        ? Object.freeze({ ok: true as const })
        : Object.freeze({
            ok: false as const,
            code: verified.error.code,
            message: verified.error.message,
          });
    },
    postSettlementJournal: () => {
      journalPosts.count += 1;
      return Object.freeze({ journalId: `journal:req_money:${journalPosts.count}` });
    },
  };

  const facts = kernelFactsForRuntime(runtime, actorId, amount);
  return { ports, journalPosts, submitCalls, runtime, actorId, facts };
}

describe('reybeam request-money message', () => {
  it('delivers as a message with no ledger effect', () => {
    const message = fixtureMessage();
    const evidence = new InMemoryRequestMoneyEvidence();
    const { ports, journalPosts, submitCalls } = createKernelBackedPorts();

    const outcome = deliverRequestMoneyMessage({
      message,
      recipient_ref: message.content.payer_ref,
      recipient_sovereign_cell_id: SOVEREIGN_CELL,
      policy: approvedPolicy(new Set([message.content.requester_ref])),
      observed_at: NOW,
      evidence,
    });

    assert.equal(outcome.kind, 'delivered');
    assert.equal(submitCalls.count, 0);
    assert.equal(journalPosts.count, 0);
    assert.equal(evidence.sealed.length, 1);
    assert.equal(evidence.sealed[0]?.event, 'MESSAGE_DELIVERED');
    void ports;
  });

  it('acceptance routes through the Wave 2 Kernel settlement path', () => {
    const message = fixtureMessage();
    const evidence = new InMemoryRequestMoneyEvidence();
    const { ports, journalPosts, submitCalls, actorId, facts } = createKernelBackedPorts({
      amount: message.content.amount,
    });

    const outcome = acceptRequestMoneyMessage({
      message,
      now: NOW,
      authority_digest: 'auth-digest-req-1',
      context: settlementContext(actorId),
      facts,
      ports,
      stampKey: STAMP_KEY,
      evidence,
    });

    assert.equal(outcome.kind, 'settled');
    assert.equal(submitCalls.count, 1);
    assert.equal(journalPosts.count, 1);
    assert.equal(outcome.wave2_attempt.path_id, REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID);
    assert.equal(outcome.wave2_attempt.journal_posted, true);
  });

  it('decline moves nothing and seals evidence', () => {
    const message = fixtureMessage();
    const evidence = new InMemoryRequestMoneyEvidence();
    const { ports, journalPosts, submitCalls } = createKernelBackedPorts();

    const outcome = declineRequestMoneyMessage({
      message,
      observed_at: NOW,
      evidence,
    });

    assert.equal(outcome.kind, 'declined');
    assert.equal(submitCalls.count, 0);
    assert.equal(journalPosts.count, 0);
    assert.equal(evidence.sealed.length, 1);
    assert.equal(evidence.sealed[0]?.event, 'REQUEST_DECLINED');
    void ports;
  });

  it('rejects acceptance when the request is expired', () => {
    const message = fixtureMessage({ expires_at: asUtcInstant('2026-08-01T00:00:00.000Z') });
    const evidence = new InMemoryRequestMoneyEvidence();
    const { ports, journalPosts, submitCalls, actorId, facts } = createKernelBackedPorts({
      amount: message.content.amount,
    });

    const outcome = acceptRequestMoneyMessage({
      message,
      now: NOW,
      authority_digest: 'auth-digest-req-1',
      context: settlementContext(actorId),
      facts,
      ports,
      stampKey: STAMP_KEY,
      evidence,
    });

    assert.equal(outcome.kind, 'refused');
    if (outcome.kind === 'refused') {
      assert.equal(outcome.code, 'REQUEST_EXPIRED');
    }
    assert.equal(submitCalls.count, 0);
    assert.equal(journalPosts.count, 0);
  });

  it('refuses delivery from an unapproved sender', () => {
    const message = fixtureMessage();
    const evidence = new InMemoryRequestMoneyEvidence();
    const { ports, submitCalls } = createKernelBackedPorts();

    const outcome = deliverRequestMoneyMessage({
      message,
      recipient_ref: message.content.payer_ref,
      recipient_sovereign_cell_id: SOVEREIGN_CELL,
      policy: approvedPolicy(new Set()),
      observed_at: NOW,
      evidence,
    });

    assert.equal(outcome.kind, 'refused');
    if (outcome.kind === 'refused') {
      assert.equal(outcome.code, 'UNAPPROVED_SENDER');
    }
    assert.equal(evidence.sealed[0]?.event, 'DELIVERY_REFUSED');
    assert.equal(submitCalls.count, 0);
    void ports;
  });

  it('kernel HOLD settles nothing but still seals evidence on acceptance attempt', () => {
    const message = fixtureMessage();
    const evidence = new InMemoryRequestMoneyEvidence();
    const { ports, journalPosts, actorId, facts } = createKernelBackedPorts({
      kernelStatus: 'HOLD',
      amount: message.content.amount,
    });

    const outcome = acceptRequestMoneyMessage({
      message,
      now: NOW,
      authority_digest: 'auth-digest-req-1',
      context: settlementContext(actorId),
      facts,
      ports,
      stampKey: STAMP_KEY,
      evidence,
    });

    assert.equal(outcome.kind, 'kernel_refused');
    assert.equal(journalPosts.count, 0);
    assert.equal(outcome.wave2_attempt.journal_posted, false);
    assert.equal(evidence.sealed[0]?.detail_code, 'HOLD');
  });
});