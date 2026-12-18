import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asAccountId } from '@solstice/domain';
import { asCustomerId } from '@solstice/domain';
import { asUtcInstant } from '@solstice/domain';
import { Money } from '@solstice/money';
import { asIntentId } from '@solstice/permissions';
import { ACTION_TYPES } from '@solstice/permissions';

import {
  executeReyBeamCommand,
  isReyBeamCommandIdempotencyPending,
  type ReyBeamCommandDependencies,
  type ReyBeamMessagingParticipantPolicy,
} from '../src/api/index.ts';
import { createImmutableApplicationObject } from '../src/application/application-object.ts';
import {
  ReyBeamDurableCrashError,
  ReyBeamDurableStore,
  reconcileScopedReceiptBacklog,
  ReyBeamRelayChain,
  defaultRelayDelegation,
  settlementOutcomesEqual,
} from '../src/index.ts';
import {
  createInMemoryReyBeamDurableStores,
  exportReyBeamRelationalMemorySnapshot,
  importReyBeamRelationalMemorySnapshot,
  InMemoryReyBeamDedupIndex,
} from '../src/durable/relational/memory-stores.ts';
import { asReyBeamIngressId, asReyBeamLocalNodeId } from '../src/durable/relational/records.ts';
import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
} from '../src/ids.ts';
import type { ReceiptIssuerKind } from '../src/receipt/scope.ts';
import type { ScopedReceipt } from '../src/receipt/scoped-receipt.ts';
import { withReyBeamOfflinePolicyFacts } from '../src/policy/offline-transfer-limits.ts';
import {
  REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
  settleOfflineTransferThroughKernel,
  type ReyBeamOfflineTransferSettlementPorts,
} from '../src/settlement/offline-transfer.ts';
import {
  checkReyBeamLedgerMonotonic,
  createFaultInjectingCommandIdempotencyStore,
  wrapSettlementPortsWithPhaseFault,
  type ReyBeamLedgerJournalListPort,
} from '../src/testing/mid-flow-fault.ts';
import { createMessagingSimulator } from '../src/testing/messaging-simulator.ts';
import { domainForSimNode, SimRelayMesh, asSimRelayNodeId } from '../src/testing/sim-relay-mesh.ts';
import type { ReyBeamRequestMoneyEvidencePort } from '../src/messaging/request-money.ts';
import { balanceOfAccount } from '../../../services/accounts/src/balances.ts';
import { PRODUCT_DEMAND_USD_GB, SOLSTICE_UK } from '../../../services/accounts/src/catalog.ts';
import { createReyBeamKernelSettlementPorts } from '../../../services/accounts/src/reybeam-settlement-ports.ts';
import {
  activateCustomer,
  createTestRuntime,
  openIntent,
  NOW,
} from '../../../services/accounts/src/test-helpers.ts';

const DEADLINE = asUtcInstant('2026-12-31T23:59:59.000Z');
const DIGEST = 'f'.repeat(64);
const STAMP_KEY = 'reybeam-fault-injection-stamp';

class MemoryEvidence implements ReyBeamRequestMoneyEvidencePort {
  seal(input: { readonly event: string }) {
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
    device_id: 'dev_fault_injection',
    device_spend_minor_before: 0n,
    beams_in_sync_window: 0,
    delegation_status: 'ACTIVE',
  });
}

function commandDeps(
  runtime: ReturnType<typeof createTestRuntime>,
  ports: ReyBeamOfflineTransferSettlementPorts,
  customerId: string,
  idempotency: ReyBeamCommandDependencies['idempotency'],
): ReyBeamCommandDependencies {
  return Object.freeze({
    now: () => NOW,
    stampKey: STAMP_KEY,
    idempotency,
    messaging: createMessagingSimulator({ approved_senders: ['identity:sender'] }),
    settlementPorts: ports,
    kernelFacts: ({ actorId, amount }) => kernelFacts(runtime, customerId, actorId, amount),
    moneyRequestPolicy: Object.freeze({
      isApprovedSender: () => true,
    } satisfies ReyBeamMessagingParticipantPolicy),
    moneyRequestEvidence: new MemoryEvidence(),
  });
}

function paymentObject(amountMinor: bigint) {
  return createImmutableApplicationObject({
    object_id: asReyBeamObjectId('obj-fault-beam'),
    object_key: asReyBeamObjectKey('origin:fault|obj:beam-1'),
    envelope_digest: asReyBeamEnvelopeDigest(DIGEST),
    economic_terms: Object.freeze({
      transfer: Money.fromMinorUnits(amountMinor, 'USD'),
      memo: 'fault-beam',
    }),
    recipient_authority: Object.freeze({
      recipient_ref: 'acct_receiver',
      authority_digest: 'auth:fault',
    }),
    lifetime_deadline: DEADLINE,
  });
}

function scopedReceipt(receiptId: string, scope: ScopedReceipt['authorized_scope']): ScopedReceipt {
  return Object.freeze({
    receipt_id: receiptId,
    object_key: String(asReyBeamObjectKey('key-fault-reconcile')),
    envelope_digest: String(asReyBeamEnvelopeDigest(DIGEST)),
    issuer_identity: 'issuer:fault',
    authorized_scope: scope,
    issuer_sequence: '1',
    observation_time: NOW,
    time_quality: 'NTP_SYNCED',
    retention_terms: { policy_id: 'reybeam/fault', min_retention_until: null },
    result_or_evidence_reference: { kind: 'none' },
    authentication: {
      scheme: 'sim-ed25519',
      public_key_id: 'key:sim',
      signature: 'sig:sim',
    },
  }) as ScopedReceipt;
}

describe('ReyBeam mid-flow fault injection', () => {
  it('reserves idempotency before BEAM_PAYMENT and recovers after storage fault without double posting', () => {
    const runtime = createTestRuntime();
    const customerId = 'cust_fault_beam';
    const { account: sender } = openedAccount(runtime, customerId, 'acct_fault_sender');
    const { account: receiver } = openedAccount(runtime, customerId, 'acct_fault_receiver');
    fund(runtime, sender.id, 10_000n);
    const journalsBefore = runtime.ledger.listJournals().length;
    const idempotency = createFaultInjectingCommandIdempotencyStore({ throwBeforeResultPut: true });
    const deps = commandDeps(runtime, createReyBeamKernelSettlementPorts(runtime), customerId, idempotency);

    const beamBody = {
      command: 'BEAM_PAYMENT' as const,
      idempotencyKey: 'fault_beam_reserve_1',
      actorId: 'operator_1',
      sender_account_id: sender.id,
      recipient_account_id: receiver.id,
      recipient_ref: 'identity:receiver',
      amount_minor_units: '1200',
      currency: 'USD',
      memo: 'fault-beam',
      object_id: 'obj_fault_beam',
      object_key: 'origin:fault|obj:beam-1',
      envelope_digest: DIGEST,
      lifetime_deadline: DEADLINE,
      authority_digest: 'auth:fault',
    };

    assert.throws(() => executeReyBeamCommand(deps, beamBody), /injected storage fault/);
    assert.equal(runtime.ledger.listJournals().length, journalsBefore + 1);
    const pending = idempotency.get({ command: 'BEAM_PAYMENT', idempotencyKey: beamBody.idempotencyKey });
    assert.ok(pending);
    assert.equal(isReyBeamCommandIdempotencyPending(pending!.result), true);

    idempotency.disableFault();
    const recovered = executeReyBeamCommand(deps, beamBody);
    assert.equal(recovered.kind, 'ok');
    assert.equal(recovered.replay, true);
    assert.equal(runtime.ledger.listJournals().length, journalsBefore + 1);
    const monotonic = checkReyBeamLedgerMonotonic({
      listJournals: () => runtime.ledger.listJournals() as ReturnType<ReyBeamLedgerJournalListPort['listJournals']>,
    });
    assert.equal(monotonic.debits_equal_credits, true);
    assert.equal(monotonic.conservation_held, true);
  });

  it('does not leave a journal when settlement faults before ledger_post', () => {
    const runtime = createTestRuntime();
    const customerId = 'cust_fault_kernel';
    openedAccount(runtime, customerId, 'acct_fault_k1');
    openedAccount(runtime, customerId, 'acct_fault_k2');
    const kernelPorts = createReyBeamKernelSettlementPorts(runtime);
    const faultPorts = wrapSettlementPortsWithPhaseFault({
      inner: kernelPorts,
      throwOnPhase: 'kernel_authorization',
    });
    const object = paymentObject(900n);
    const journalsBefore = runtime.ledger.listJournals().length;
    assert.throws(
      () =>
        settleOfflineTransferThroughKernel({
          object,
          context: Object.freeze({
            actorId: 'operator_1',
            senderAccountId: 'acct_fault_k1',
            recipientAccountId: 'acct_fault_k2',
            requestedAt: NOW,
            idempotencyKey: 'fault_kernel_phase',
          }),
          facts: kernelFacts(runtime, customerId, 'operator_1', object.economic_terms.transfer),
          ports: faultPorts,
          stampKey: STAMP_KEY,
        }),
      /kernel_authorization/,
    );
    assert.equal(runtime.ledger.listJournals().length, journalsBefore);
  });

  it('rolls back relational snapshot import on a simulated storage fault mid-restore', async () => {
    const stores = createInMemoryReyBeamDurableStores();
    const localNodeId = asReyBeamLocalNodeId('node:relational-fault');
    await stores.dedup.insert(
      Object.freeze({
        localNodeId,
        originIdentity: 'device:relational',
        objectId: 'obj_rel_1',
        envelopeDigest: DIGEST,
        firstAcceptedIngressId: asReyBeamIngressId('ingress_rel_1'),
        acceptedAt: NOW,
      }),
    );
    const baseline = await exportReyBeamRelationalMemorySnapshot(stores);
    const mutated = {
      ...baseline,
      dedup: Object.freeze([
        ...baseline.dedup,
        Object.freeze({
          localNodeId,
          originIdentity: 'device:relational',
          objectId: 'obj_rel_2',
          envelopeDigest: DIGEST,
          firstAcceptedIngressId: asReyBeamIngressId('ingress_rel_2'),
          acceptedAt: NOW,
        }),
      ]),
    };
    await assert.rejects(
      () =>
        importReyBeamRelationalMemorySnapshot(stores, mutated, {
          afterTable: (table) => {
            if (table === 'pendingReceipts') {
              throw new Error('injected relational storage fault');
            }
          },
        }),
      /injected relational storage fault/,
    );
    const afterFault = await exportReyBeamRelationalMemorySnapshot(stores);
    assert.equal(JSON.stringify(afterFault), JSON.stringify(baseline));
  });

  it('recovers durable state after crash mid-mutation and preserves reconciliation order independence', () => {
    const store = new ReyBeamDurableStore();
    const object = paymentObject(100n);
    const at = NOW;
    store.crashBeforeCommit = 'BEFORE_COMMIT';
    assert.throws(
      () => store.mutate({ kind: 'ADMIT_INBOX', input: { object, admitted_at: at } }, at),
      (error: Error) => error instanceof ReyBeamDurableCrashError,
    );
    store.recoverFromCrash();
    const snapshot = store.exportSnapshot();
    assert.equal(snapshot.inbox_by_object_key.size, 0);

    assert.equal(store.mutate({ kind: 'ADMIT_INBOX', input: { object, admitted_at: at } }, at).ok, true);
    const receipts: readonly ScopedReceipt[] = [
      Object.freeze({ ...scopedReceipt('rcpt-fault-1', 'RELAY_STORED'), object_key: String(object.object_key) }),
      Object.freeze({ ...scopedReceipt('rcpt-fault-2', 'LOCAL_QUEUED'), object_key: String(object.object_key) }),
    ];
    const classify = (): ReceiptIssuerKind => 'TRANSPORT';
    const forward = reconcileScopedReceiptBacklog(String(object.object_key), receipts, classify);
    const reverse = reconcileScopedReceiptBacklog(String(object.object_key), receipts, classify, [1, 0]);
    assert.equal(forward.ok, true);
    assert.equal(reverse.ok, true);
    if (forward.ok && reverse.ok) {
      assert.equal(settlementOutcomesEqual(forward.value, reverse.value), true);
    }
  });

  it('settles borrowed-link queue after partition flap without duplicate settlement stamps', () => {
    const runtime = createTestRuntime();
    const customer = activateCustomer(runtime, 'cust_fault_relay');
    runtime.accountsService.open(openIntent({ id: 'open_sf_s', accountId: 'acct_sf_s', ownerId: customer.id }));
    runtime.accountsService.open(openIntent({ id: 'open_sf_r', accountId: 'acct_sf_r', ownerId: customer.id }));
    runtime.money.deposit({
      id: asIntentId('dep_sf'),
      actionType: ACTION_TYPES.POST_DEPOSIT,
      idempotencyKey: 'dep_sf',
      actorId: 'operator_1',
      requestedAt: NOW,
      purpose: 'CUSTOMER_FUNDING',
      payload: { accountId: asAccountId('acct_sf_s'), amount: Money.fromMinorUnits(4000n, 'USD') },
    });

    const sender = asSimRelayNodeId('node_fault_sender');
    const relay = asSimRelayNodeId('node_fault_relay');
    const settler = asSimRelayNodeId('node_fault_settler');
    const mesh = new SimRelayMesh({
      nodes: [
        {
          node_id: sender,
          domain: domainForSimNode('US', 'sender'),
          operating_partition: 'US',
          reybeam_participating: true,
          online: false,
          can_settle_when_online: false,
        },
        {
          node_id: relay,
          domain: domainForSimNode('US', 'relay'),
          operating_partition: 'US',
          reybeam_participating: true,
          online: false,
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
        { from: sender, to: relay },
        { from: relay, to: settler },
      ],
    });

    let settleCalls = 0;
    const object = paymentObject(1100n);
    const chain = new ReyBeamRelayChain({
      mesh,
      settlement: {
        settleOfflineTransfer(request) {
          settleCalls += 1;
          const result = runtime.money.transfer({
            id: asIntentId(request.idempotency_key),
            actionType: ACTION_TYPES.INTERNAL_TRANSFER,
            idempotencyKey: request.idempotency_key,
            actorId: 'operator_1',
            requestedAt: NOW,
            purpose: 'CUSTOMER_TRANSFER',
            payload: {
              sourceAccountId: asAccountId(request.sender_account_ref),
              destinationAccountId: asAccountId(request.recipient_account_ref),
              amount: request.object.economic_terms.transfer,
            },
          });
          if (result.outcome !== 'POSTED') {
            return {
              kind: 'rejected',
              code: 'TRANSFER_FAILED',
              message: 'transfer failed',
              evidence_ref: 'ev-fault',
            };
          }
          return {
            kind: 'settled',
            evidence_ref: `ev-${request.idempotency_key}`,
            journal_fingerprint: result.journal.id,
          };
        },
      },
      stamps: {
        createSettledStamp: ({ object_key, evidence_ref }) => scopedReceipt(`rcpt-${evidence_ref}`, 'SETTLED'),
      },
      now: () => NOW,
    });

    const queued = chain.beamOfflinePayment({
      sender_node: sender,
      settlement_node: settler,
      delivery_domain: domainForSimNode('US', 'settler'),
      object,
      delegation: defaultRelayDelegation(NOW, 3),
      sender_account_ref: 'acct_sf_s',
      recipient_account_ref: 'acct_sf_r',
      idempotency_key: 'fault_borrowed_link_1',
    });
    assert.equal(queued.delivery.kind, 'queued');

    mesh.setNodeOnline(relay, true);
    const settled = chain.flushBorrowedLinkAndSettle(relay, settler, settler, {
      sender_account_ref: 'acct_sf_s',
      recipient_account_ref: 'acct_sf_r',
      idempotency_key: 'fault_borrowed_link_1',
    });
    assert.ok(settled);
    assert.equal(settled!.delivery.kind, 'settled');
    assert.equal(settleCalls, 1);

    const monotonic = checkReyBeamLedgerMonotonic({
      listJournals: () => runtime.ledger.listJournals() as ReturnType<ReyBeamLedgerJournalListPort['listJournals']>,
    });
    assert.equal(monotonic.debits_equal_credits, true);
    const senderBal = balanceOfAccount(runtime.ledger, runtime.accounts.get(asAccountId('acct_sf_s'))!);
    assert.equal(senderBal.ok && senderBal.value.minorUnits === 2900n, true);
  });

  it('restores dedup reserve after a failed insert without leaving a partial row', async () => {
    const dedup = new InMemoryReyBeamDedupIndex();
    const record = Object.freeze({
      localNodeId: asReyBeamLocalNodeId('node:dedup-fault'),
      originIdentity: 'device:dedup',
      objectId: 'obj_dedup_1',
      envelopeDigest: DIGEST,
      firstAcceptedIngressId: asReyBeamIngressId('ingress_dedup_1'),
      acceptedAt: NOW,
    });
    await dedup.insert(record);
    await assert.rejects(() => dedup.insert(record), /already reserved/);
    const list = await dedup.listAllForBackup();
    assert.equal(list.length, 1);
  });
});