import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asCustomerId } from '@solstice/domain';
import { asUtcInstant } from '@solstice/domain';
import { Money } from '@solstice/money';
import { asIntentId } from '@solstice/permissions';
import { activateCustomer, createTestRuntime } from '../../../../services/accounts/src/test-helpers.ts';
import type { SimulationRuntime } from '../../../../services/accounts/src/runtime.ts';
import { PRODUCT_DEMAND_USD_GB, SOLSTICE_UK } from '../../../../services/accounts/src/catalog.ts';

import { createImmutableApplicationObject } from '../application/application-object.ts';
import {
  asReyBeamAttemptId,
  asReyBeamDomain,
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
  asReyBeamTransportProfile,
} from '../ids.ts';
import { asReyBeamLocalNodeId } from '../durable/relational/records.ts';
import { createRelayDelegation } from '../settlement/relay-delegation.ts';
import { withDefaultReyBeamOfflinePolicyFacts } from '../policy/offline-transfer-limits.ts';
import {
  REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
  verifyOfflineSettlementStamp,
  type ReyBeamKernelSettlementDecision,
  type ReyBeamOfflineSettlementContext,
  type ReyBeamOfflineTransferSettlementFacts,
  type ReyBeamOfflineTransferSettlementPorts,
  type ReyBeamRecordedExecutionAuthority,
} from '../settlement/offline-transfer.ts';
import { createTransportAttempt } from './transport-attempt.ts';
import { processBorrowedLinkRelay } from './borrowed-link.ts';

const NOW = asUtcInstant('2026-08-13T15:00:00.000Z');
const STAMP_KEY = 'reybeam-settlement-stamp-test-key';

function fixtureObject() {
  return createImmutableApplicationObject({
    object_id: asReyBeamObjectId('obj-borrowed-1'),
    object_key: asReyBeamObjectKey('key-borrowed-1'),
    envelope_digest: asReyBeamEnvelopeDigest('a'.repeat(64)),
    economic_terms: Object.freeze({
      transfer: Money.fromMinorUnits(50_00n, 'USD'),
      memo: 'borrowed-link-fixture',
    }),
    recipient_authority: Object.freeze({
      recipient_ref: 'recipient-borrowed-1',
      authority_digest: 'auth-digest-borrowed-1',
    }),
    lifetime_deadline: asUtcInstant('2026-12-31T23:59:59Z'),
  });
}

function fixtureAttempt(object: ReturnType<typeof fixtureObject>) {
  return createTransportAttempt(object, {
    attempt_id: asReyBeamAttemptId('attempt-borrowed-1'),
    ingress_domain: asReyBeamDomain('sender.mesh'),
    egress_domain: asReyBeamDomain('relay.mesh'),
    selected_profile: asReyBeamTransportProfile('borrowed-link-v0'),
    fragment_progress: { fragments_total: 1, fragments_delivered: 1 },
    durable_handoff_state: { kind: 'queued', holder_domain: asReyBeamDomain('relay.mesh') },
    retries: { count: 0 },
  });
}

function settlementContext(actorId: string): ReyBeamOfflineSettlementContext {
  return Object.freeze({
    actorId,
    senderAccountId: 'acct_sender_1',
    recipientAccountId: 'acct_recipient_1',
    requestedAt: NOW,
  });
}

type SimState = {
  journalPosts: number;
  evidenceBefore: number;
  evidenceAfter: number;
  recordedAuthority: ReyBeamRecordedExecutionAuthority | null;
};

function kernelFactsForRuntime(
  runtime: SimulationRuntime,
  actorId: string,
): ReyBeamOfflineTransferSettlementFacts {
  const customer = runtime.customers.get(asCustomerId('cust_borrowed_settle'));
  if (!customer) {
    throw new Error('expected customer for kernel facts');
  }
  const amount = Money.fromMinorUnits(50_00n, 'USD');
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
    'dev_borrowed_link_test',
  ) as ReyBeamOfflineTransferSettlementFacts;
}

function createKernelBackedPorts(options: {
  kernelStatus?: ReyBeamKernelSettlementDecision['status'];
}): {
  ports: ReyBeamOfflineTransferSettlementPorts;
  state: SimState;
  actorId: string;
  runtime: SimulationRuntime;
} {
  const runtime = createTestRuntime();
  activateCustomer(runtime, 'cust_borrowed_settle');
  const actorId = 'operator_1';
  const state: SimState = {
    journalPosts: 0,
    evidenceBefore: 0,
    evidenceAfter: 0,
    recordedAuthority: null,
  };

  const ports: ReyBeamOfflineTransferSettlementPorts = {
    submitOfflineTransferSettlement: ({ intent, facts }) => {
      state.evidenceBefore = runtime.evidence.count();
      if (options.kernelStatus && options.kernelStatus !== 'ALLOW') {
        const record = runtime.evidence.seal('KERNEL_DECISION', {
          intentId: intent.id,
          status: options.kernelStatus,
        });
        state.evidenceAfter = runtime.evidence.count();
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
        facts as never,
      );
      state.evidenceAfter = runtime.evidence.count();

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
      if (authority) {
        state.recordedAuthority = authority;
      }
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
    postSettlementJournal: ({ authority, intent, evidenceRecordId }) => {
      state.journalPosts += 1;
      return Object.freeze({ journalId: `journal:${intent.id}:${evidenceRecordId}` });
    },
  };

  return { ports, state, actorId, runtime };
}

describe('borrowed-link relay and settlement ping', () => {
  it('forwards without settling when the relay is offline', () => {
    const object = fixtureObject();
    const attempt = fixtureAttempt(object);
    const delegation = createRelayDelegation({ relay_node_id: 'relay-1', hop_limit: 3 });
    let submitCalls = 0;
    const ports: ReyBeamOfflineTransferSettlementPorts = {
      submitOfflineTransferSettlement: () => {
        submitCalls += 1;
        throw new Error('settlement must not run offline');
      },
      verifyExecutionAuthority: () => ({ ok: true }),
      postSettlementJournal: () => {
        throw new Error('journal must not post offline');
      },
    };

    const outcome = processBorrowedLinkRelay({
      connectivity: 'OFFLINE',
      node: {
        localNodeId: asReyBeamLocalNodeId('node-relay-1'),
        runsReyBeam: true,
        authorizedRelay: true,
      },
      delegation,
      attempt,
      object,
      frame: { frame_id: 'frame-offline-1' },
      settlementContext: settlementContext('actor-relay-1'),
      settlementFacts: Object.freeze({}),
      settlementPorts: ports,
      settlementStampKey: STAMP_KEY,
    });

    assert.equal(outcome.kind, 'forwarded');
    assert.equal(submitCalls, 0);
    assert.equal(outcome.delegation.hops_consumed, 1);
    assert.equal(outcome.attempt.immutable_binding.envelope_digest, object.envelope_digest);
  });

  it('settles through the Kernel when online and returns a verifiable stamp', () => {
    const object = fixtureObject();
    const attempt = fixtureAttempt(object);
    const delegation = createRelayDelegation({ relay_node_id: 'relay-1', hop_limit: 3 });
    const { ports, state, actorId, runtime } = createKernelBackedPorts({});
    const context = settlementContext(actorId);

    const outcome = processBorrowedLinkRelay({
      connectivity: 'ONLINE',
      node: {
        localNodeId: asReyBeamLocalNodeId('node-relay-1'),
        runsReyBeam: true,
        authorizedRelay: true,
      },
      delegation,
      attempt,
      object,
      frame: { frame_id: 'frame-online-1' },
      settlementContext: context,
      settlementFacts: kernelFactsForRuntime(runtime, actorId),
      settlementPorts: ports,
      settlementStampKey: STAMP_KEY,
    });

    assert.equal(outcome.kind, 'settled');
    assert.equal(state.journalPosts, 1);
    assert.ok(state.evidenceAfter > state.evidenceBefore);
    assert.equal(outcome.stamp.envelope_digest, object.envelope_digest);
    assert.ok(state.recordedAuthority);

    const verified = verifyOfflineSettlementStamp({
      stampKey: STAMP_KEY,
      stamp: outcome.stamp,
      object,
      ports,
      context,
    });
    assert.equal(verified.ok, true);
  });

  it('HOLD/BLOCK settle nothing and still seal evidence', () => {
    for (const status of ['HOLD', 'BLOCK'] as const) {
      const object = fixtureObject();
      const attempt = fixtureAttempt(object);
      const delegation = createRelayDelegation({ relay_node_id: 'relay-1', hop_limit: 3 });
      const { ports, state, actorId } = createKernelBackedPorts({ kernelStatus: status });

      const outcome = processBorrowedLinkRelay({
        connectivity: 'ONLINE',
        node: {
          localNodeId: asReyBeamLocalNodeId('node-relay-1'),
          runsReyBeam: true,
          authorizedRelay: true,
        },
        delegation,
        attempt,
        object,
        frame: { frame_id: `frame-${status}` },
        settlementContext: settlementContext(actorId),
        settlementFacts: Object.freeze({}),
        settlementPorts: ports,
        settlementStampKey: STAMP_KEY,
      });

      assert.equal(outcome.kind, 'settlement_refused');
      assert.equal(outcome.settlement.decision.status, status);
      assert.equal(state.journalPosts, 0);
      assert.ok(state.evidenceAfter >= state.evidenceBefore);
    }
  });

  it('rejects relay from a device that is not running ReyBeam', () => {
    const object = fixtureObject();
    const { ports, actorId } = createKernelBackedPorts({});
    const outcome = processBorrowedLinkRelay({
      connectivity: 'ONLINE',
      node: {
        localNodeId: asReyBeamLocalNodeId('node-passive-1'),
        runsReyBeam: false,
        authorizedRelay: true,
      },
      delegation: createRelayDelegation({ relay_node_id: 'relay-1', hop_limit: 3 }),
      attempt: fixtureAttempt(object),
      object,
      frame: { frame_id: 'frame-passive' },
      settlementContext: settlementContext(actorId),
      settlementFacts: Object.freeze({}),
      settlementPorts: ports,
      settlementStampKey: STAMP_KEY,
    });
    assert.equal(outcome.kind, 'rejected');
    assert.equal(outcome.code, 'NON_REYBEAM_NODE');
  });
});