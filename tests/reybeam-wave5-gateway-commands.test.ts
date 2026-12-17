import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asAccountId } from '../packages/domain/src/account.ts';
import { asCustomerId } from '../packages/domain/src/customer.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import { Money } from '../packages/money/src/money.ts';
import { asIntentId } from '../packages/permissions/src/action-intent.ts';
import { ACTION_TYPES } from '../packages/permissions/src/action-types.ts';
import {
  createInMemoryReyBeamCommandIdempotencyStore,
  executeReyBeamCommand,
  executeReyBeamCommandAsync,
  type ReyBeamCommandDependencies,
  type ReyBeamMessagingParticipantPolicy,
} from '../packages/reybeam/src/api/index.ts';
import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
} from '../packages/reybeam/src/ids.ts';
import {
  createRequestMoneyMessage,
  type ReyBeamRequestMoneyEvidencePort,
  type ReyBeamRequestMoneyEvidenceSealInput,
} from '../packages/reybeam/src/messaging/request-money.ts';
import { createMessagingSimulator } from '../packages/reybeam/src/testing/messaging-simulator.ts';
import {
  REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
  type ReyBeamKernelSettlementDecision,
  type ReyBeamOfflineTransferSettlementPorts,
} from '../packages/reybeam/src/settlement/offline-transfer.ts';
import { balanceOfAccount } from '../services/accounts/src/balances.ts';
import { PRODUCT_DEMAND_USD_GB, SOLSTICE_UK } from '../services/accounts/src/catalog.ts';
import {
  activateCustomer,
  createTestRuntime,
  openIntent,
  NOW,
} from '../services/accounts/src/test-helpers.ts';
import { createReyBeamKernelSettlementPorts } from '../services/accounts/src/reybeam-settlement-ports.ts';
import {
  handleReyBeamGatewayRequest,
  buildReyBeamGatewayDependencies,
} from '../services/reybeam-gateway/src/gateway.ts';

const DEADLINE = asUtcInstant('2026-12-31T23:59:59.000Z');
const DIGEST = 'e'.repeat(64);
const STAMP_KEY = 'reybeam-wave5-test-stamp';

class MemoryEvidence implements ReyBeamRequestMoneyEvidencePort {
  seal(input: ReyBeamRequestMoneyEvidenceSealInput) {
    return Object.freeze({ evidenceRecordId: `ev_${input.event}` });
  }
}

function openedAccount(runtime: ReturnType<typeof createTestRuntime>, customerId: string, accountId: string) {
  const customer = activateCustomer(runtime, customerId);
  const opened = runtime.accountsService.open(
    openIntent({ id: `open_${accountId}`, accountId, ownerId: customer.id }),
  );
  assert.equal(opened.outcome, 'OPENED');
  if (opened.outcome !== 'OPENED') {
    throw new Error('expected OPENED');
  }
  return { customer, account: opened.account };
}

function fund(runtime: ReturnType<typeof createTestRuntime>, accountId: string, minor: bigint) {
  const posted = runtime.money.deposit({
    id: asIntentId(`dep_${accountId}`),
    actionType: ACTION_TYPES.POST_DEPOSIT,
    idempotencyKey: `dep_${accountId}`,
    actorId: 'operator_1',
    requestedAt: NOW,
    purpose: 'CUSTOMER_FUNDING',
    payload: {
      accountId: asAccountId(accountId),
      amount: Money.fromMinorUnits(minor, 'USD'),
    },
  });
  assert.equal(posted.outcome, 'POSTED');
}

function kernelFacts(runtime: ReturnType<typeof createTestRuntime>, customerId: string, actorId: string, amount: Money) {
  const customer = runtime.customers.get(asCustomerId(customerId));
  if (!customer) {
    throw new Error(`missing customer ${customerId}`);
  }
  return Object.freeze({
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
}

function commandDeps(
  runtime: ReturnType<typeof createTestRuntime>,
  ports: ReyBeamOfflineTransferSettlementPorts,
  customerId: string,
): ReyBeamCommandDependencies {
  return Object.freeze({
    now: () => NOW,
    stampKey: STAMP_KEY,
    idempotency: createInMemoryReyBeamCommandIdempotencyStore(),
    messaging: createMessagingSimulator({ approved_senders: ['identity:sender'] }),
    settlementPorts: ports,
    kernelFacts: ({ actorId, amount }) => kernelFacts(runtime, customerId, actorId, amount),
    moneyRequestPolicy: Object.freeze({
      isApprovedSender: (input) => input.sender_ref === 'hin:alice.offline.v0',
    } satisfies ReyBeamMessagingParticipantPolicy),
    moneyRequestEvidence: new MemoryEvidence(),
  });
}

const defaultInfra = Object.freeze({
  moneyCommandsEnabled: true,
  messagingCommandsEnabled: true,
  actorCapabilities: new Set([REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE]),
});

describe('ReyBeam Wave 5 gateway commands', () => {
  it('replays a money command idempotency key without double posting', async () => {
    const runtime = createTestRuntime();
    const customerId = 'cust_wave5_idem';
    const { account: sender } = openedAccount(runtime, customerId, 'acct_sender_idem');
    const { account: receiver } = openedAccount(runtime, customerId, 'acct_receiver_idem');
    fund(runtime, sender.id, 5_000n);
    const deps = buildReyBeamGatewayDependencies({
      runtime,
      stampKey: STAMP_KEY,
      customerIdForFacts: customerId,
    });

    const body = JSON.stringify({
      actorId: 'operator_1',
      sender_account_id: sender.id,
      recipient_account_id: receiver.id,
      recipient_ref: 'identity:receiver',
      amount_minor_units: '1500',
      currency: 'USD',
      memo: 'wave5-idem',
      object_id: 'obj_idem_1',
      object_key: 'origin:sender|obj:idem-1',
      envelope_digest: DIGEST,
      lifetime_deadline: DEADLINE,
      authority_digest: 'auth:idem-1',
    });

    const first = await handleReyBeamGatewayRequest({
      method: 'POST',
      path: '/api/v1/reybeam/commands/beam-payment',
      body,
      idempotencyHeader: 'wave5_beam_idem_1',
      actorId: 'operator_1',
      deps,
      infrastructure: defaultInfra,
    });
    assert.equal(first.status, 200);
    assert.equal((first.body as { replay: boolean }).replay, false);

    const senderAfterFirst = balanceOfAccount(runtime.ledger, sender);
    assert.equal(senderAfterFirst.ok, true);
    const second = await handleReyBeamGatewayRequest({
      method: 'POST',
      path: '/api/v1/reybeam/commands/beam-payment',
      body,
      idempotencyHeader: 'wave5_beam_idem_1',
      actorId: 'operator_1',
      deps,
      infrastructure: defaultInfra,
    });
    assert.equal(second.status, 200);
    assert.equal((second.body as { replay: boolean }).replay, true);
    const senderAfterSecond = balanceOfAccount(runtime.ledger, sender);
    assert.equal(senderAfterSecond.ok, true);
    if (senderAfterFirst.ok && senderAfterSecond.ok) {
      assert.equal(senderAfterSecond.value.minorUnits, senderAfterFirst.value.minorUnits);
    }
  });

  it('does not post journals when Kernel refuses and still seals evidence', () => {
    const runtime = createTestRuntime();
    const customerId = 'cust_wave5_block';
    activateCustomer(runtime, customerId);
    let submitCalls = 0;
    const kernelPorts = createReyBeamKernelSettlementPorts(runtime);
    const ports: ReyBeamOfflineTransferSettlementPorts = {
      ...kernelPorts,
      submitOfflineTransferSettlement: (input) => {
        submitCalls += 1;
        const record = runtime.evidence.seal('KERNEL_DECISION', {
          intentId: input.intent.id,
          status: 'BLOCK',
        });
        return Object.freeze({
          status: 'BLOCK',
          intentId: input.intent.id,
          actionType: input.intent.actionType,
          evidenceRecordId: record.evidenceId,
          executionAuthority: null,
        } satisfies ReyBeamKernelSettlementDecision);
      },
    };
    const deps = commandDeps(runtime, ports, customerId);
    const journalsBefore = runtime.ledger.listJournals().length;
    const evidenceBefore = runtime.evidence.count();

    const outcome = executeReyBeamCommand(deps, {
      command: 'BEAM_PAYMENT',
      idempotencyKey: 'wave5_kernel_block',
      actorId: 'operator_1',
      sender_account_id: 'acct_unused',
      recipient_account_id: 'acct_unused2',
      recipient_ref: 'identity:r',
      amount_minor_units: '100',
      currency: 'USD',
      memo: 'blocked',
      object_id: 'obj_block',
      object_key: 'origin:s|obj:block',
      envelope_digest: DIGEST,
      lifetime_deadline: DEADLINE,
      authority_digest: 'auth:block',
    });

    assert.equal(outcome.kind, 'ok');
    assert.equal((outcome.result as { kind: string }).kind, 'refused');
    assert.equal(submitCalls, 1);
    assert.ok(runtime.evidence.count() > evidenceBefore);
    assert.equal(runtime.ledger.listJournals().length, journalsBefore);
  });

  it('delivers a non-money send-message command through the messaging port', async () => {
    const runtime = createTestRuntime();
    const deps = commandDeps(runtime, createReyBeamKernelSettlementPorts(runtime), 'cust_wave5_msg');
    activateCustomer(runtime, 'cust_wave5_msg');
    const outcome = await executeReyBeamCommandAsync(deps, {
      command: 'SEND_MESSAGE',
      message_id: 'msg_wave5_1',
      sender_ref: 'identity:sender',
      recipient_ref: 'identity:recipient',
      body_utf8: 'offline hello',
    });
    assert.equal(outcome.kind, 'ok');
    const delivered = (outcome.result as { delivered: { ok: boolean } }).delivered;
    assert.equal(delivered.ok, true);
  });

  it('gateway handler delegates settlement to injected domain ports (no direct ledger in handler)', async () => {
    const runtime = createTestRuntime();
    const customerId = 'cust_delegate';
    const { account: sender } = openedAccount(runtime, customerId, 'acct_delegate_sender');
    const { account: receiver } = openedAccount(runtime, customerId, 'acct_delegate_receiver');
    fund(runtime, sender.id, 2_000n);

    let postCalls = 0;
    const kernelPorts = createReyBeamKernelSettlementPorts(runtime);
    const ports: ReyBeamOfflineTransferSettlementPorts = {
      ...kernelPorts,
      postSettlementJournal: (input) => {
        postCalls += 1;
        return kernelPorts.postSettlementJournal(input);
      },
    };
    const deps: ReyBeamCommandDependencies = Object.freeze({
      ...buildReyBeamGatewayDependencies({ runtime, customerIdForFacts: customerId }),
      settlementPorts: ports,
    });

    const message = createRequestMoneyMessage({
      request_id: 'req_delegate',
      requester_ref: 'hin:bob.offline.v0',
      payer_ref: 'hin:alice.offline.v0',
      amount: Money.fromMinorUnits(400n, 'USD'),
      purpose: 'delegate test',
      expires_at: DEADLINE,
      sovereign_cell_id: 'cell-us-1',
      object_id: asReyBeamObjectId('obj_delegate'),
      object_key: asReyBeamObjectKey('origin:bob|obj:delegate'),
      envelope_digest: asReyBeamEnvelopeDigest(DIGEST),
      conversation_id: 'conv_delegate',
      created_at: NOW,
    });

    const outcome = await executeReyBeamCommandAsync(deps, {
      command: 'ACCEPT_MONEY_REQUEST',
      idempotencyKey: 'wave5_accept_delegate',
      actorId: 'operator_1',
      message,
      sender_account_id: sender.id,
      recipient_account_id: receiver.id,
      authority_digest: 'auth:delegate',
    });

    assert.equal(outcome.kind, 'ok');
    assert.equal((outcome.result as { kind: string }).kind, 'settled');
    assert.equal(postCalls, 1);
  });
});