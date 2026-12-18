import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asAccountId, asCustomerId, asUtcInstant, isOk } from '@solstice/domain';
import { Money } from '@solstice/money';
import { ACTION_TYPES, asIntentId, type ExecutionAuthority } from '@solstice/permissions';

import { balanceOfAccount } from '../../../services/accounts/src/balances.ts';
import { PRODUCT_DEMAND_USD_GB, SOLSTICE_UK } from '../../../services/accounts/src/catalog.ts';
import { activateCustomer, createTestRuntime, openIntent, NOW } from '../../../services/accounts/src/test-helpers.ts';
import type { SimulationRuntime } from '../../../services/accounts/src/runtime.ts';
import { createImmutableApplicationObject } from '../src/application/application-object.ts';
import { asReyBeamEnvelopeDigest, asReyBeamObjectId, asReyBeamObjectKey } from '../src/ids.ts';
import { withDefaultReyBeamOfflinePolicyFacts } from '../src/policy/offline-transfer-limits.ts';
import {
  createReyBeamObservabilityBundle,
  logBlobContainsForbiddenTokens,
  offlineTransferTracePropagated,
  settleOfflineTransferWithObservability,
  validateOfflineTransferObservability,
  REYBEAM_OFFLINE_TRANSFER_TRACE_MILESTONES,
  type ReyBeamOfflineTransferSettlementPorts,
  type ReyBeamOfflineTransferSettlementFacts,
  type ReyBeamRecordedExecutionAuthority,
  REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
} from '../src/index.ts';
import {
  createReyBeamGatewayPlane,
  dispatchReyBeamGatewayRequest,
} from '../../../services/reybeam-gateway/src/index.ts';

const DEADLINE = asUtcInstant('2026-12-31T23:59:59.000Z');
const STAMP_KEY = 'reybeam-observability-stamp-key';
const SENSITIVE_MEMO = 'do-not-log-this-transfer-memo';

function kernelFactsForRuntime(runtime: SimulationRuntime, actorId: string): ReyBeamOfflineTransferSettlementFacts {
  const customer = runtime.customers.get(asCustomerId('cust_sender_obs'));
  if (!customer) {
    throw new Error('expected sender customer');
  }
  const amount = Money.fromMinorUnits(1_500n, 'USD');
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
    'dev_observability_e2e',
  ) as ReyBeamOfflineTransferSettlementFacts;
}

function createKernelBackedPorts(runtime: SimulationRuntime): ReyBeamOfflineTransferSettlementPorts {
  return {
    submitOfflineTransferSettlement: ({ intent, facts }) => {
      const scopedPayload = Object.freeze({
        ...intent.payload,
        accountId: asAccountId(intent.payload.sender_account_id),
      });
      const decision = runtime.kernel.submit(
        {
          id: asIntentId(intent.id),
          actionType: intent.actionType,
          payload: scopedPayload,
          idempotencyKey: intent.idempotencyKey,
          actorId: intent.actorId,
          requestedAt: intent.requestedAt,
          purpose: intent.purpose,
        },
        facts as never,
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
          accountId: intent.payload.sender_account_id,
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
    postSettlementJournal: ({ authority, intent, evidenceRecordId }) => {
      const payload = intent.payload;
      const amount = Money.fromMinorUnits(BigInt(payload.transfer_minor_units), payload.transfer_currency);
      const executionAuthority: ExecutionAuthority = Object.freeze({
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
      });
      const journal = runtime.ledger.postJournal({
        idempotencyKey: authority.idempotencyKey,
        executionAuthority,
        actionType: intent.actionType,
        evidenceRecordId,
        postings: [
          { accountId: asAccountId(payload.sender_account_id), direction: 'DEBIT', amount },
          { accountId: asAccountId(payload.recipient_account_id), direction: 'CREDIT', amount },
        ],
      });
      return Object.freeze({ journalId: journal.id });
    },
  };
}

describe('ReyBeam Wave 5 observability — offline transfer correlation', () => {
  it('carries one correlation id across intent, kernel, authority, ledger, settlement, and evidence', () => {
    const runtime = createTestRuntime();
    activateCustomer(runtime, 'cust_sender_obs');
    const openedSender = runtime.accountsService.open(
      openIntent({ id: 'open_sender_obs', accountId: 'acct_sender_obs', ownerId: 'cust_sender_obs' }),
    );
    assert.equal(openedSender.outcome, 'OPENED');
    if (openedSender.outcome !== 'OPENED') {
      throw new Error('expected OPENED sender account');
    }
    activateCustomer(runtime, 'cust_receiver_obs');
    const openedReceiver = runtime.accountsService.open(
      openIntent({ id: 'open_receiver_obs', accountId: 'acct_receiver_obs', ownerId: 'cust_receiver_obs' }),
    );
    assert.equal(openedReceiver.outcome, 'OPENED');
    runtime.money.deposit({
      id: asIntentId('fund_sender_obs'),
      actionType: ACTION_TYPES.POST_DEPOSIT,
      idempotencyKey: 'fund_sender_obs',
      actorId: 'operator_1',
      requestedAt: NOW,
      purpose: 'CUSTOMER_FUNDING',
      payload: {
        accountId: asAccountId('acct_sender_obs'),
        amount: Money.fromMinorUnits(10_000n, 'USD'),
      },
    });

    const object = createImmutableApplicationObject({
      object_id: asReyBeamObjectId('obj_obs_1'),
      object_key: asReyBeamObjectKey('payment:obs|req:1'),
      envelope_digest: asReyBeamEnvelopeDigest('a'.repeat(64)),
      economic_terms: Object.freeze({
        transfer: Money.fromMinorUnits(1_500n, 'USD'),
        memo: SENSITIVE_MEMO,
      }),
      recipient_authority: Object.freeze({
        recipient_ref: 'identity:receiver-obs',
        authority_digest: 'auth:obs',
      }),
      lifetime_deadline: DEADLINE,
    });

    const bundle = createReyBeamObservabilityBundle();
    const correlationId = 'corr_reybeam_offline_e2e_1';
    const outcome = settleOfflineTransferWithObservability({
      object,
      context: Object.freeze({
        actorId: 'operator_1',
        senderAccountId: 'acct_sender_obs',
        recipientAccountId: 'acct_receiver_obs',
        requestedAt: NOW,
      }),
      facts: kernelFactsForRuntime(runtime, 'operator_1'),
      ports: createKernelBackedPorts(runtime),
      stampKey: STAMP_KEY,
      observability: Object.freeze({ bundle, correlationId, requestId: 'req_obs_e2e' }),
    });

    assert.equal(outcome.result.kind, 'settled');
    assert.equal(validateOfflineTransferObservability(outcome.trace), true);
    assert.equal(offlineTransferTracePropagated(outcome.trace.spans), true);
    assert.equal(outcome.trace.correlationId, correlationId);
    for (const milestone of REYBEAM_OFFLINE_TRANSFER_TRACE_MILESTONES) {
      const span = outcome.trace.spans.find((row) => row.name === milestone);
      assert.ok(span, milestone);
      assert.equal(span.attributes.correlationId, correlationId);
    }

    for (const record of bundle.logs.records()) {
      const blob = JSON.stringify(record);
      assert.equal(logBlobContainsForbiddenTokens(blob, [SENSITIVE_MEMO, 'message_body', object.economic_terms.memo]), false);
      assert.equal(blob.includes('transfer_minor_units'), false);
    }

    const senderBal = balanceOfAccount(runtime.ledger, openedSender.account);
    assert.equal(isOk(senderBal), true);
    if (isOk(senderBal)) {
      assert.equal(senderBal.value.minorUnits, 8_500n);
    }
    const plane = createReyBeamGatewayPlane();
    plane.observability.logs.emit({
      service: 'reybeam-gateway',
      severity: 'INFO',
      message: 'gateway attached to observability bundle',
      correlationId,
      traceId: outcome.trace.traceId,
      requestId: 'req_obs_e2e',
    });
    const health = dispatchReyBeamGatewayRequest(plane, 'GET', '/health');
    assert.ok(health);
    assert.equal(health.status, 200);
  });
});