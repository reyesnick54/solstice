import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asAccountId } from '@solstice/domain';
import { asCustomerId } from '@solstice/domain';
import { asUtcInstant } from '@solstice/domain';
import { isOk } from '@solstice/domain';
import { Money } from '@solstice/money';
import { ACTION_TYPES, asIntentId, type ExecutionAuthority } from '@solstice/permissions';

import { activateCustomer, createTestRuntime, openIntent, NOW } from '../../../services/accounts/src/test-helpers.ts';
import { balanceOfAccount } from '../../../services/accounts/src/balances.ts';
import type { SimulationRuntime } from '../../../services/accounts/src/runtime.ts';
import { PRODUCT_DEMAND_USD_GB, SOLSTICE_UK } from '../../../services/accounts/src/catalog.ts';

import {
  REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID,
  REYBEAM_DEFAULT_PER_DEVICE_TRANSFER_CAP_MINOR,
  withReyBeamOfflinePolicyFacts,
  ReyBeamInfrastructureKillSwitchRegistry,
  ReyBeamMessagingConsentRegistry,
  ReyBeamOfflineGateway,
  asReyBeamEnvelopeDigest,
  asReyBeamTransportProfile,
  asReyBeamDomain,
  buildMasterReleaseGateInputFromFullStack,
  createBleTransportSimulator,
  createInMemoryReyBeamDedupStore,
  createMessagingAlertSink,
  createMessagingSimulator,
  evaluateReyBeamMasterReleaseGate,
  sealMessagingContentForSimulation,
  syntheticWave3ReleaseGateBaseline,
  syntheticWave4MessagingReleaseGateBaseline,
} from '../src/index.ts';
import { domainForSimNode, SimRelayMesh, asSimRelayNodeId } from '../src/testing/sim-relay-mesh.ts';
import {
  REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
  type ReyBeamOfflineTransferSettlementFacts,
  type ReyBeamOfflineTransferSettlementPorts,
  type ReyBeamRecordedExecutionAuthority,
} from '../src/settlement/offline-transfer.ts';
import { buildMoneyRequestMessage } from '../src/messaging/flow-request-money.ts';

const DEADLINE = asUtcInstant('2026-12-31T23:59:59.000Z');
const STAMP_KEY = 'reybeam-full-stack-stamp-key';
const DIGEST = asReyBeamEnvelopeDigest(
  'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3',
);

function openedAccount(runtime: SimulationRuntime, customerId: string, accountId: string) {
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

function fundAccount(runtime: SimulationRuntime, accountId: string, minor: bigint) {
  const result = runtime.money.deposit({
    id: asIntentId(`fund_${accountId}`),
    actionType: ACTION_TYPES.POST_DEPOSIT,
    idempotencyKey: `fund_${accountId}`,
    actorId: 'operator_1',
    requestedAt: NOW,
    purpose: 'CUSTOMER_FUNDING',
    payload: {
      accountId: asAccountId(accountId),
      amount: Money.fromMinorUnits(minor, 'USD'),
    },
  });
  assert.equal(result.outcome, 'POSTED');
}

function kernelFactsForRuntime(
  runtime: SimulationRuntime,
  actorId: string,
  amount: Money = Money.fromMinorUnits(2_500n, 'USD'),
): ReyBeamOfflineTransferSettlementFacts {
  const customer = runtime.customers.get(asCustomerId('cust_sender_fullstack'));
  if (!customer) {
    throw new Error('expected sender customer');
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
  return withReyBeamOfflinePolicyFacts(base as Record<string, unknown>, amount, {
    device_id: 'dev_full_stack',
    device_spend_minor_before: 0n,
    beams_in_sync_window: 0,
    delegation_status: 'ACTIVE',
  }) as ReyBeamOfflineTransferSettlementFacts;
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
      const amount = Money.fromMinorUnits(
        BigInt(payload.transfer_minor_units),
        payload.transfer_currency,
      );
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

function crossCellMesh() {
  const receiver = asSimRelayNodeId('node_eu_receiver_fs');
  const euRelay = asSimRelayNodeId('node_eu_gateway_fs');
  const sender = asSimRelayNodeId('node_us_sender_fs');
  const usRelay = asSimRelayNodeId('node_us_relay_fs');
  const settler = asSimRelayNodeId('node_us_settler_fs');
  const mesh = new SimRelayMesh({
    nodes: [
      {
        node_id: receiver,
        domain: domainForSimNode('EU', 'receiver'),
        operating_partition: 'EU',
        reybeam_participating: true,
        online: true,
        can_settle_when_online: false,
      },
      {
        node_id: euRelay,
        domain: domainForSimNode('EU', 'gateway'),
        operating_partition: 'EU',
        reybeam_participating: true,
        online: true,
        can_settle_when_online: false,
      },
      {
        node_id: sender,
        domain: domainForSimNode('US', 'sender'),
        operating_partition: 'US',
        reybeam_participating: true,
        online: false,
        can_settle_when_online: false,
      },
      {
        node_id: usRelay,
        domain: domainForSimNode('US', 'relay'),
        operating_partition: 'US',
        reybeam_participating: true,
        online: true,
        can_settle_when_online: false,
      },
      {
        node_id: settler,
        domain: domainForSimNode('US', 'settler'),
        operating_partition: 'US',
        reybeam_participating: true,
        online: true,
        can_settle_when_online: true,
      },
    ],
    edges: [
      { from: receiver, to: euRelay },
      { from: euRelay, to: sender },
      { from: sender, to: usRelay },
      { from: usRelay, to: settler },
    ],
  });
  return { mesh, receiver, euRelay, sender, usRelay, settler };
}

describe('ReyBeam Wave 5 full-stack conformance', () => {
  it('runs canonical object → wire → transport → Kernel settlement → messaging → gateway', async () => {
    const runtime = createTestRuntime();
    const { account: senderAcct } = openedAccount(runtime, 'cust_sender_fullstack', 'acct_sender_fs');
    const { account: receiverAcct } = openedAccount(runtime, 'cust_receiver_fullstack', 'acct_receiver_fs');
    fundAccount(runtime, senderAcct.id, 10_000n);
    const amountMinor = 2_500n;

    const wireRequest = buildMoneyRequestMessage({
      conversation_id: 'conv-full-stack',
      request_id: 'req-full-stack-1',
      requestor_identity_ref: 'identity:eu-receiver',
      payer_identity_ref: 'identity:us-sender',
      terms: Object.freeze({
        amount: Money.fromMinorUnits(amountMinor, 'USD'),
        memo: 'wave5-full-stack',
      }),
      created_at: NOW,
      expires_at: DEADLINE,
      sealing_secret: 'full-stack-secret',
    });
    assert.equal(wireRequest.wire_frame.beamIdHex.length, 64);

    const { mesh, receiver, sender, usRelay, settler } = crossCellMesh();
    const consent = new ReyBeamMessagingConsentRegistry();
    consent.register({
      owner_identity_ref: 'identity:us-sender',
      approved_peer_identity_refs: new Set(['identity:eu-receiver']),
      operating_partition: 'US',
    });
    consent.register({
      owner_identity_ref: 'identity:eu-receiver',
      approved_peer_identity_refs: new Set(['identity:us-sender']),
      operating_partition: 'EU',
    });

    const gateway = new ReyBeamOfflineGateway({
      mesh,
      consent,
      alerts: createMessagingAlertSink(),
      now: () => NOW,
      settlementPorts: createKernelBackedPorts(runtime),
      settlementStampKey: STAMP_KEY,
      kernelFacts: (actorId) =>
        kernelFactsForRuntime(runtime, actorId, Money.fromMinorUnits(amountMinor, 'USD')),
    });

    gateway.recordEnvelopeDigest(DIGEST);
    gateway.recordEnvelopeDigest(DIGEST);
    gateway.recordRelayEvent(
      Object.freeze({ relay_node_participant: true, relay_attempted: true }),
    );

    const sealedSample = sealMessagingContentForSimulation(
      Uint8Array.from(Buffer.from('wave5-gateway-sample', 'utf8')),
    );
    gateway.recordSettlementAttempt(
      Object.freeze({
        path_id: REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID,
        intent_materialized: true,
        kernel_submitted: true,
        kernel_decision: 'ALLOW',
        execution_authority_verified: true,
        journal_posted: true,
        evidence_sealed: true,
      }),
    );

    const parties = Object.freeze({
      receiver_identity_ref: 'identity:eu-receiver',
      sender_identity_ref: 'identity:us-sender',
      conversation_id: 'conv-full-stack',
      sealing_secret: 'full-stack-secret',
    });
    const nodes = Object.freeze({
      receiver_node: receiver,
      sender_node: sender,
      settlement_node: settler,
      receiver_domain: domainForSimNode('EU', 'receiver'),
      sender_domain: domainForSimNode('US', 'sender'),
      settlement_domain: domainForSimNode('US', 'settler'),
      receiver_partition: 'EU',
      sender_partition: 'US',
    });

    const completed = await gateway.completeOfflineMoneyFlow({
      parties,
      nodes,
      terms: Object.freeze({
        amount: Money.fromMinorUnits(amountMinor, 'USD'),
        memo: 'wave5-full-stack',
      }),
      request_id: 'req-full-stack-1',
      expires_at: DEADLINE,
      federated_allowed_partitions: ['EU', 'US'],
      settlement_actor_id: 'operator_1',
      sender_account_ref: senderAcct.id,
      recipient_account_ref: receiverAcct.id,
      payment_object_id: 'pay-obj-full-stack-1',
      envelope_digest: String(DIGEST),
      idempotency_key: 'reybeam-fs-settle-1',
      relay_allowed_partitions: ['EU', 'US'],
      offline_holder: sender,
      online_lender: usRelay,
    });

    assert.equal(completed.kind, 'completed');
    if (completed.kind !== 'completed') {
      throw new Error('expected completed flow');
    }
    assert.equal(completed.completion.reconcile_ok, true);

    const paymentObject = completed.completion.accept.payment_object;
    assert.equal(paymentObject.envelope_digest, DIGEST);
    assert.equal(paymentObject.economic_terms.transfer.minorUnits, amountMinor);

    const senderBal = balanceOfAccount(runtime.ledger, senderAcct);
    const receiverBal = balanceOfAccount(runtime.ledger, receiverAcct);
    assert.equal(isOk(senderBal) && senderBal.value.minorUnits, 7_500n);
    assert.equal(isOk(receiverBal) && receiverBal.value.minorUnits, 2_500n);

    const telemetry = gateway.exportTelemetry();
    const bleMeta = createBleTransportSimulator(
      {
        adapter_id: 'ble-sim-full-stack',
        domain: asReyBeamDomain('device.alice.offline'),
        profile: asReyBeamTransportProfile('ble-sim-v0'),
      },
      { live_dependency_reachable: false },
    ).metadata;
    const messagingMeta = createMessagingSimulator({
      adapter_id: 'messaging-sim-full-stack',
      approved_senders: ['identity:us-sender'],
    }).metadata;

    const killRegistry = new ReyBeamInfrastructureKillSwitchRegistry();
    const engaged = killRegistry.engage({
      scope: 'offline_transfer',
      target: 'global',
      reason: 'full-stack rehearsal',
      actor_kind: 'HUMAN_OPERATOR',
      engaged_at: String(NOW),
    });

    const dedup = createInMemoryReyBeamDedupStore();
    const gateInput = buildMasterReleaseGateInputFromFullStack({
      wave1_invariants: gateway.wave1InvariantSnapshot(),
      wave3: syntheticWave3ReleaseGateBaseline(bleMeta, DIGEST),
      wave4: Object.freeze({
        ...syntheticWave4MessagingReleaseGateBaseline(messagingMeta),
        outbound_content_samples: Object.freeze([sealedSample]),
        settlement_attempts: telemetry.settlement_attempts,
        content_observations: Object.freeze([]),
      }),
      transfer_minor_units: amountMinor,
      per_device_cap_minor_units: REYBEAM_DEFAULT_PER_DEVICE_TRANSFER_CAP_MINOR,
      ledger_debited_minor: amountMinor,
      ledger_credited_minor: amountMinor,
      double_spend_probe: Object.freeze({
        store: dedup,
        identity: Object.freeze({
          object_key: paymentObject.object_key,
          envelope_digest: paymentObject.envelope_digest,
        }),
        now: NOW,
      }),
      kill_switch_posture: Object.freeze({
        registry: killRegistry,
        engaged_kill_switch_id: engaged.kill_switch_id,
      }),
    });

    const master = evaluateReyBeamMasterReleaseGate(gateInput);
    assert.equal(master.passed, true, JSON.stringify(master.violations));
    assert.equal(master.wave3.passed, true);
    assert.equal(master.wave4.passed, true);
  });
});