import assert from 'node:assert/strict';

import { asAccountId, asCustomerId, asUtcInstant } from '@solstice/domain';
import { Money } from '@solstice/money';
import { asIntentId, AUTHORITY_TTL_MS, type ExecutionAuthority } from '@solstice/permissions';
import { addMs, FrozenClock } from '@solstice/config';
import { activateCustomer, createTestRuntime } from '../../../../services/accounts/src/test-helpers.ts';
import type { SimulationRuntime } from '../../../../services/accounts/src/runtime.ts';
import { PRODUCT_DEMAND_USD_GB, SOLSTICE_UK } from '../../../../services/accounts/src/catalog.ts';
import { createImmutableApplicationObject } from '../../src/application/application-object.ts';
import {
  asReyBeamAttemptId,
  asReyBeamDomain,
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
  asReyBeamTransportProfile,
} from '../../src/ids.ts';
import { asReyBeamLocalNodeId } from '../../src/durable/relational/records.ts';
import { createRelayDelegation } from '../../src/settlement/relay-delegation.ts';
import {
  createRequestMoneyMessage,
  type ReyBeamRequestMoneyMessage,
} from '../../src/messaging/request-money.ts';
import { createTransportAttempt } from '../../src/transport/transport-attempt.ts';
import {
  REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
  materializeOfflineTransferSettlementIntent,
  type ReyBeamKernelSettlementDecision,
  type ReyBeamOfflineSettlementContext,
  type ReyBeamOfflineTransferSettlementFacts,
  type ReyBeamOfflineTransferSettlementPorts,
  type ReyBeamRecordedExecutionAuthority,
} from '../../src/settlement/offline-transfer.ts';
import { REYBEAM_KERNEL_DECISIONS_THAT_SETTLE_NOTHING } from '../../src/settlement/wave2-path.ts';

export const HARNESS_NOW = asUtcInstant('2026-08-13T15:00:00.000Z');
export const HARNESS_DEADLINE = asUtcInstant('2026-12-31T23:59:59.000Z');
export const HARNESS_STAMP_KEY = 'reybeam-kernel-gating-harness-stamp';
export const HARNESS_SOVEREIGN_CELL = 'cell-us-gating-1';

export const REYBEAM_DOCUMENTED_MONEY_MUTATORS = Object.freeze([
  Object.freeze({
    id: 'settleOfflineTransferThroughKernel',
    path: 'packages/reybeam/src/settlement/offline-transfer.ts',
  }),
  Object.freeze({
    id: 'settleOfflineTransferWithObservability',
    path: 'packages/reybeam/src/observability/settlement.ts',
  }),
  Object.freeze({
    id: 'acceptRequestMoneyMessage',
    path: 'packages/reybeam/src/messaging/request-money.ts',
  }),
  Object.freeze({
    id: 'processBorrowedLinkRelay',
    path: 'packages/reybeam/src/transport/borrowed-link.ts',
  }),
  Object.freeze({
    id: 'executeReyBeamCommand:BEAM_PAYMENT',
    path: 'packages/reybeam/src/api/commands.ts',
  }),
  Object.freeze({
    id: 'executeReyBeamCommand:ACCEPT_MONEY_REQUEST',
    path: 'packages/reybeam/src/api/commands.ts',
  }),
  Object.freeze({
    id: 'postReyBeamOfflineSettlementJournal',
    path: 'services/accounts/src/money-movement.ts',
    kernelGatingSymbol: 'postReyBeamOfflineSettlementJournal',
  }),
] as const);

export const NON_SETTLING_KERNEL_DECISIONS = REYBEAM_KERNEL_DECISIONS_THAT_SETTLE_NOTHING;

/**
 * Product middleware outcomes (packages/kernel/src/middleware.ts) are not
 * ReyBeam settlement statuses; REQUIRE_MANUAL_REVIEW is the canonical Kernel REQUIRE_* decision.
 */
export const PRODUCT_STEP_UP_OUTCOME = 'REQUIRE_STEP_UP_AUTH' as const;

export type PortHarnessOptions = Readonly<{
  kernelStatus?: ReyBeamKernelSettlementDecision['status'];
  allowWithoutAuthority?: boolean;
  verifyAuthority?: boolean;
}>;

export type PortHarness = Readonly<{
  ports: ReyBeamOfflineTransferSettlementPorts;
  runtime: SimulationRuntime;
  actorId: string;
  facts: ReyBeamOfflineTransferSettlementFacts;
  journalPosts: { count: number };
  submitCalls: { count: number };
  context: ReyBeamOfflineSettlementContext;
}>;

export function fixtureSettlementObject() {
  return createImmutableApplicationObject({
    object_id: asReyBeamObjectId('obj_kernel_gating_1'),
    object_key: asReyBeamObjectKey('origin:gating|obj:1'),
    envelope_digest: asReyBeamEnvelopeDigest('c'.repeat(64)),
    economic_terms: Object.freeze({
      transfer: Money.fromMinorUnits(42_00n, 'USD'),
      memo: 'kernel-gating-harness',
    }),
    recipient_authority: Object.freeze({
      recipient_ref: 'hin:recipient.gating.v0',
      authority_digest: 'auth-digest-gating-1',
    }),
    lifetime_deadline: HARNESS_DEADLINE,
  });
}

export function fixtureRequestMoneyMessage(): ReyBeamRequestMoneyMessage {
  return createRequestMoneyMessage({
    request_id: 'req_kernel_gating_1',
    requester_ref: 'hin:alice.gating.v0',
    payer_ref: 'hin:bob.gating.v0',
    amount: Money.fromMinorUnits(42_00n, 'USD'),
    purpose: 'kernel gating harness',
    expires_at: HARNESS_DEADLINE,
    sovereign_cell_id: HARNESS_SOVEREIGN_CELL,
    object_id: asReyBeamObjectId('obj_req_gating_1'),
    object_key: asReyBeamObjectKey('origin:alice|obj:req_gating_1'),
    envelope_digest: asReyBeamEnvelopeDigest('d'.repeat(64)),
    conversation_id: 'conv_gating_1',
    created_at: HARNESS_NOW,
  });
}

export function borrowedLinkFixtures(object: ReturnType<typeof fixtureSettlementObject>) {
  const attempt = createTransportAttempt(object, {
    attempt_id: asReyBeamAttemptId('attempt_gating_1'),
    ingress_domain: asReyBeamDomain('sender.mesh'),
    egress_domain: asReyBeamDomain('relay.mesh'),
    selected_profile: asReyBeamTransportProfile('borrowed-link-v0'),
    fragment_progress: { fragments_total: 1, fragments_delivered: 1 },
    durable_handoff_state: { kind: 'queued', holder_domain: asReyBeamDomain('relay.mesh') },
    retries: { count: 0 },
  });
  const delegation = createRelayDelegation({ relay_node_id: 'relay-gating-1', hop_limit: 3 });
  return Object.freeze({ attempt, delegation });
}

function kernelFactsForRuntime(
  runtime: SimulationRuntime,
  actorId: string,
  amount: Money,
): ReyBeamOfflineTransferSettlementFacts {
  const customer = runtime.customers.get(asCustomerId('cust_kernel_gating'));
  if (!customer) {
    throw new Error('expected customer cust_kernel_gating');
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

function recordedAuthorityFromDecision(
  decision: { executionAuthority: ExecutionAuthority | null },
): ReyBeamRecordedExecutionAuthority | null {
  return decision.executionAuthority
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
}

export function createPortHarness(options?: PortHarnessOptions): PortHarness {
  const amount = Money.fromMinorUnits(42_00n, 'USD');
  const runtime = createTestRuntime();
  activateCustomer(runtime, 'cust_kernel_gating');
  const actorId = 'operator_gating_1';
  const journalPosts = { count: 0 };
  const submitCalls = { count: 0 };
  const verifyAuthority = options?.verifyAuthority !== false;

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
          payload: Object.freeze({
            ...intent.payload,
            accountId: asAccountId(intent.payload.sender_account_id),
          }),
          idempotencyKey: intent.idempotencyKey,
          actorId: intent.actorId,
          requestedAt: intent.requestedAt,
          purpose: intent.purpose,
        },
        submitFacts as never,
      );

      let authority = recordedAuthorityFromDecision(decision);
      if (options?.allowWithoutAuthority === true) {
        authority = null;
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
      if (!verifyAuthority) {
        return Object.freeze({
          ok: false as const,
          code: 'AUTHORITY_REJECTED',
          message: 'harness rejected authority verification',
        });
      }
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
      return Object.freeze({ journalId: `journal:gating:${journalPosts.count}` });
    },
  };

  const context: ReyBeamOfflineSettlementContext = Object.freeze({
    actorId,
    senderAccountId: 'acct_gating_sender',
    recipientAccountId: 'acct_gating_recipient',
    requestedAt: HARNESS_NOW,
  });

  return Object.freeze({
    ports,
    runtime,
    actorId,
    facts: kernelFactsForRuntime(runtime, actorId, amount),
    journalPosts,
    submitCalls,
    context,
  });
}

export function assertEvidenceSealed(
  evidenceRecordId: string | null | undefined,
  message: string,
): void {
  assert.equal(typeof evidenceRecordId, 'string', message);
  assert.ok((evidenceRecordId ?? '').length > 0, message);
}

export function forgedExecutionAuthority(intentId: string): ReyBeamRecordedExecutionAuthority {
  const clock = new FrozenClock(HARNESS_NOW);
  const runtime = createTestRuntime({ clock });
  const forged = runtime.issuer.issue(
    {
      authorityId: 'ea_forged_gating',
      actionType: REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
      accountId: 'acct_gating_sender',
      intentId,
      idempotencyKey: `forged:${intentId}`,
      amount: Money.fromMinorUnits(1n, 'USD'),
      issuedAt: HARNESS_NOW,
      expiresAt: addMs(HARNESS_NOW, AUTHORITY_TTL_MS),
    },
    runtime.clock,
  );
  return Object.freeze({
    authorityId: forged.authorityId,
    actionType: forged.actionType,
    accountId: forged.accountId,
    intentId: forged.intentId,
    idempotencyKey: forged.idempotencyKey,
    amountMinorUnits: forged.amountMinorUnits,
    amountCurrency: forged.amountCurrency,
    issuedAt: forged.issuedAt,
    expiresAt: forged.expiresAt,
    signature: 'invalid-signature-for-harness',
  });
}

export function intentIdForHarnessObject(): string {
  const object = fixtureSettlementObject();
  return materializeOfflineTransferSettlementIntent(object, {
    actorId: 'operator_gating_1',
    senderAccountId: 'acct_gating_sender',
    recipientAccountId: 'acct_gating_recipient',
    requestedAt: HARNESS_NOW,
  }).id;
}