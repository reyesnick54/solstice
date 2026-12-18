import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { asAccountId } from '@solstice/domain';
import { Money } from '@solstice/money';
import { LedgerInvariantError } from '@solstice/ledger';

import {
  createInMemoryReyBeamCommandIdempotencyStore,
  executeReyBeamCommand,
  type ReyBeamCommandDependencies,
  type ReyBeamMessagingParticipantPolicy,
} from '../src/api/index.ts';
import { createReyBeamObservabilityBundle } from '../src/index.ts';
import {
  acceptRequestMoneyMessage,
  type ReyBeamRequestMoneyEvidencePort,
  type ReyBeamRequestMoneyEvidenceSealInput,
} from '../src/messaging/request-money.ts';
import { settleOfflineTransferWithObservability } from '../src/observability/settlement.ts';
import {
  settlementDecisionSettles,
  settleOfflineTransferThroughKernel,
  type ReyBeamKernelSettlementDecision,
} from '../src/settlement/offline-transfer.ts';
import { DECISION_STATUSES } from '@solstice/permissions';
import { REYBEAM_KERNEL_DECISIONS_THAT_SETTLE_NOTHING } from '../src/settlement/wave2-path.ts';
import { postReyBeamOfflineSettlementJournal } from '../../../services/accounts/src/money-movement.ts';
import { activateCustomer, createTestRuntime, openIntent } from '../../../services/accounts/src/test-helpers.ts';
import { processBorrowedLinkRelay } from '../src/transport/borrowed-link.ts';
import { createMessagingSimulator } from '../src/testing/messaging-simulator.ts';
import { asReyBeamLocalNodeId } from '../src/durable/relational/records.ts';
import {
  HARNESS_NOW,
  HARNESS_STAMP_KEY,
  NON_SETTLING_KERNEL_DECISIONS,
  PRODUCT_STEP_UP_OUTCOME,
  REYBEAM_DOCUMENTED_MONEY_MUTATORS,
  assertEvidenceSealed,
  borrowedLinkFixtures,
  createPortHarness,
  fixtureRequestMoneyMessage,
  fixtureSettlementObject,
  forgedExecutionAuthority,
  intentIdForHarnessObject,
} from './helpers/money-mutator-kernel-harness.ts';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');

class MemoryEvidence implements ReyBeamRequestMoneyEvidencePort {
  readonly sealed: ReyBeamRequestMoneyEvidenceSealInput[] = [];

  seal(input: ReyBeamRequestMoneyEvidenceSealInput) {
    this.sealed.push(input);
    return Object.freeze({ evidenceRecordId: `ev_gating_${this.sealed.length}` });
  }
}

function commandDeps(harness: ReturnType<typeof createPortHarness>): ReyBeamCommandDependencies {
  return Object.freeze({
    now: () => HARNESS_NOW,
    stampKey: HARNESS_STAMP_KEY,
    idempotency: createInMemoryReyBeamCommandIdempotencyStore(),
    messaging: createMessagingSimulator({ approved_senders: ['hin:alice.gating.v0'] }),
    settlementPorts: harness.ports,
    kernelFacts: () => harness.facts,
    moneyRequestPolicy: Object.freeze({
      isApprovedSender: () => true,
    } satisfies ReyBeamMessagingParticipantPolicy),
    moneyRequestEvidence: new MemoryEvidence(),
  });
}

function invokeSettleThroughKernel(harness: ReturnType<typeof createPortHarness>) {
  const object = fixtureSettlementObject();
  const result = settleOfflineTransferThroughKernel({
    object,
    context: harness.context,
    facts: harness.facts,
    ports: harness.ports,
    stampKey: HARNESS_STAMP_KEY,
  });
  return Object.freeze({
    result,
    evidenceRecordId: result.kind === 'refused' ? result.decision.evidenceRecordId : result.decision.evidenceRecordId,
  });
}

function invokeSettleWithObservability(harness: ReturnType<typeof createPortHarness>) {
  const object = fixtureSettlementObject();
  const outcome = settleOfflineTransferWithObservability({
    object,
    context: harness.context,
    facts: harness.facts,
    ports: harness.ports,
    stampKey: HARNESS_STAMP_KEY,
    observability: Object.freeze({
      bundle: createReyBeamObservabilityBundle(),
      correlationId: 'corr_kernel_gating_obs',
      requestId: 'req_kernel_gating_obs',
    }),
  });
  return Object.freeze({
    result: outcome.result,
    evidenceRecordId: outcome.result.kind === 'refused'
      ? outcome.result.decision.evidenceRecordId
      : outcome.result.decision.evidenceRecordId,
  });
}

function invokeAcceptRequestMoney(harness: ReturnType<typeof createPortHarness>) {
  const message = fixtureRequestMoneyMessage();
  const evidence = new MemoryEvidence();
  const outcome = acceptRequestMoneyMessage({
    message,
    now: HARNESS_NOW,
    authority_digest: 'auth:gating-accept',
    context: harness.context,
    facts: harness.facts,
    ports: harness.ports,
    stampKey: HARNESS_STAMP_KEY,
    evidence,
  });
  const evidenceRecordId =
    outcome.kind === 'kernel_refused'
      ? outcome.settlement.decision.evidenceRecordId
      : outcome.kind === 'settled'
        ? outcome.settlement.decision.evidenceRecordId
        : null;
  return Object.freeze({ result: outcome, evidenceRecordId });
}

function invokeBorrowedLinkRelay(harness: ReturnType<typeof createPortHarness>) {
  const object = fixtureSettlementObject();
  const { attempt, delegation } = borrowedLinkFixtures(object);
  const outcome = processBorrowedLinkRelay({
    connectivity: 'ONLINE',
    node: {
      localNodeId: asReyBeamLocalNodeId('node-gating-relay'),
      runsReyBeam: true,
      authorizedRelay: true,
    },
    delegation,
    attempt,
    object,
    frame: { frame_id: 'frame-gating-1' },
    settlementContext: harness.context,
    settlementFacts: harness.facts,
    settlementPorts: harness.ports,
    settlementStampKey: HARNESS_STAMP_KEY,
  });
  const evidenceRecordId =
    outcome.kind === 'settlement_refused' ? outcome.settlement.decision.evidenceRecordId : null;
  return Object.freeze({ result: outcome, evidenceRecordId });
}

function invokeBeamPaymentCommand(harness: ReturnType<typeof createPortHarness>) {
  const object = fixtureSettlementObject();
  const deps = commandDeps(harness);
  const commandOutcome = executeReyBeamCommand(deps, {
    command: 'BEAM_PAYMENT',
    idempotencyKey: 'kernel_gating_beam_payment',
    actorId: harness.actorId,
    sender_account_id: harness.context.senderAccountId,
    recipient_account_id: harness.context.recipientAccountId,
    recipient_ref: object.recipient_authority.recipient_ref,
    amount_minor_units: object.economic_terms.transfer.minorUnits.toString(),
    currency: object.economic_terms.transfer.currency,
    memo: object.economic_terms.memo,
    object_id: object.object_id,
    object_key: object.object_key,
    envelope_digest: object.envelope_digest,
    lifetime_deadline: object.lifetime_deadline,
    authority_digest: object.recipient_authority.authority_digest,
  });
  assert.equal(commandOutcome.kind, 'ok');
  const result = commandOutcome.result as { kind: string; decision?: { evidenceRecordId: string } };
  return Object.freeze({
    result,
    evidenceRecordId: result.kind === 'refused' ? result.decision?.evidenceRecordId : undefined,
  });
}

function invokeAcceptMoneyRequestCommand(harness: ReturnType<typeof createPortHarness>) {
  const message = fixtureRequestMoneyMessage();
  const deps = commandDeps(harness);
  const commandOutcome = executeReyBeamCommand(deps, {
    command: 'ACCEPT_MONEY_REQUEST',
    idempotencyKey: 'kernel_gating_accept_money',
    actorId: harness.actorId,
    message,
    sender_account_id: harness.context.senderAccountId,
    recipient_account_id: harness.context.recipientAccountId,
    authority_digest: 'auth:gating-command-accept',
  });
  assert.equal(commandOutcome.kind, 'ok');
  const result = commandOutcome.result as { kind: string; settlement?: { decision: { evidenceRecordId: string } } };
  const evidenceRecordId =
    result.kind === 'kernel_refused' ? result.settlement?.decision.evidenceRecordId : undefined;
  return Object.freeze({ result, evidenceRecordId });
}

function refusedKernelStatus(result: unknown): string | undefined {
  if (typeof result !== 'object' || result === null) {
    return undefined;
  }
  const row = result as { kind?: string; decision?: { status: string }; settlement?: { decision: { status: string } } };
  if (row.kind === 'refused' && row.decision) {
    return row.decision.status;
  }
  if (row.kind === 'kernel_refused' && row.settlement) {
    return row.settlement.decision.status;
  }
  if (row.kind === 'settlement_refused' && row.settlement) {
    return row.settlement.decision.status;
  }
  return undefined;
}

function assertMoneyMutatorRefused(result: unknown, expectedStatus?: string): void {
  const status = refusedKernelStatus(result);
  assert.notEqual(status, undefined);
  if (expectedStatus !== undefined) {
    assert.equal(status, expectedStatus);
  } else {
    assert.equal(status, 'BLOCK');
  }
}

function assertMoneyMutatorDidNotSettle(result: unknown): void {
  if (typeof result !== 'object' || result === null) {
    assert.fail('expected refusal result object');
  }
  const kind = (result as { kind?: string }).kind;
  assert.equal(
    kind === 'refused' || kind === 'kernel_refused' || kind === 'settlement_refused',
    true,
  );
}

const DOMAIN_MONEY_INVOKERS = Object.freeze([
  Object.freeze({ id: 'settleOfflineTransferThroughKernel', invoke: invokeSettleThroughKernel }),
  Object.freeze({ id: 'settleOfflineTransferWithObservability', invoke: invokeSettleWithObservability }),
  Object.freeze({ id: 'acceptRequestMoneyMessage', invoke: invokeAcceptRequestMoney }),
  Object.freeze({ id: 'processBorrowedLinkRelay', invoke: invokeBorrowedLinkRelay }),
  Object.freeze({ id: 'executeReyBeamCommand:BEAM_PAYMENT', invoke: invokeBeamPaymentCommand }),
  Object.freeze({ id: 'executeReyBeamCommand:ACCEPT_MONEY_REQUEST', invoke: invokeAcceptMoneyRequestCommand }),
] as const);

describe('ReyBeam money mutator kernel gating', () => {
  it('documents every ReyBeam money-moving mutator for this hardening wave', () => {
    assert.equal(REYBEAM_DOCUMENTED_MONEY_MUTATORS.length, 7);
    assert.deepEqual(
      REYBEAM_DOCUMENTED_MONEY_MUTATORS.map((row) => row.id),
      [...DOMAIN_MONEY_INVOKERS.map((row) => row.id), 'postReyBeamOfflineSettlementJournal'],
    );
  });

  it('lists postReyBeamOfflineSettlementJournal in scripts/check-kernel-gating.mjs', () => {
    const script = readFileSync(join(REPO_ROOT, 'scripts/check-kernel-gating.mjs'), 'utf8');
    assert.match(script, /postReyBeamOfflineSettlementJournal/);
    assert.match(script, /services\/accounts\/src\/money-movement\.ts/);
  });

  it('matches canonical Kernel decision statuses to ReyBeam non-settling decisions', () => {
    for (const status of DECISION_STATUSES) {
      if (status === 'ALLOW') {
        assert.equal(settlementDecisionSettles(status), true);
        continue;
      }
      assert.equal(settlementDecisionSettles(status), false);
    }
    assert.equal(
      (REYBEAM_KERNEL_DECISIONS_THAT_SETTLE_NOTHING as readonly string[]).includes('HOLD'),
      true,
    );
    assert.equal(settlementDecisionSettles('REQUIRE_MANUAL_REVIEW'), false);
  });

  it('documents STEP_UP_AUTH and REQUIRE_* as non-settling product outcomes (not settlement ALLOW)', () => {
    const documentedProductOutcomes = [
      'REQUIRE_STEP_UP_AUTH',
      'REQUIRE_APPROVAL',
      'REQUIRE_COMPLIANCE_REVIEW',
    ] as const;
    for (const outcome of documentedProductOutcomes) {
      assert.notEqual(outcome, 'ALLOW');
    }
    assert.equal(PRODUCT_STEP_UP_OUTCOME, 'REQUIRE_STEP_UP_AUTH');
    for (const status of NON_SETTLING_KERNEL_DECISIONS) {
      assert.equal(settlementDecisionSettles(status), false);
    }
  });

  for (const { id, invoke } of DOMAIN_MONEY_INVOKERS) {
    describe(id, () => {
      it('refuses without a verified Execution Authority when Kernel returns ALLOW', () => {
        const harness = createPortHarness({ allowWithoutAuthority: true });
        const { result, evidenceRecordId } = invoke(harness);
        assert.equal(harness.journalPosts.count, 0);
        assert.equal(harness.submitCalls.count, 1);
        assertMoneyMutatorRefused(result);
        assertEvidenceSealed(evidenceRecordId, `${id} must seal evidence when refusing missing authority`);
      });

      it('refuses when Execution Authority verification fails', () => {
        const harness = createPortHarness({ verifyAuthority: false });
        const journalsBefore = harness.runtime.ledger.listJournals().length;
        const { result } = invoke(harness);
        assert.equal(harness.journalPosts.count, 0);
        assert.equal(harness.runtime.ledger.listJournals().length, journalsBefore);
        assertMoneyMutatorDidNotSettle(result);
      });

      for (const status of NON_SETTLING_KERNEL_DECISIONS) {
        it(`Kernel ${status} settles nothing and still seals evidence`, () => {
          const harness = createPortHarness({ kernelStatus: status });
          const evidenceBefore = harness.runtime.evidence.count();
          const journalsBefore = harness.runtime.ledger.listJournals().length;
          const { result, evidenceRecordId } = invoke(harness);
          assert.equal(harness.journalPosts.count, 0);
          assert.equal(harness.runtime.ledger.listJournals().length, journalsBefore);
          assert.ok(harness.runtime.evidence.count() >= evidenceBefore);
          assertMoneyMutatorRefused(result, status);
          assertEvidenceSealed(evidenceRecordId, `${id} must seal evidence for ${status}`);
        });
      }
    });
  }

  describe('postReyBeamOfflineSettlementJournal', () => {
    it('refuses ledger posting without a verified Execution Authority', () => {
      const runtime = createTestRuntime();
      activateCustomer(runtime, 'cust_journal_gating');
      const sender = runtime.accountsService.open(
        openIntent({ id: 'open_sender_journal_gating', accountId: 'acct_gating_sender', ownerId: 'cust_journal_gating' }),
      );
      const receiver = runtime.accountsService.open(
        openIntent({
          id: 'open_receiver_journal_gating',
          accountId: 'acct_gating_recipient',
          ownerId: 'cust_journal_gating',
        }),
      );
      assert.equal(sender.outcome, 'OPENED');
      assert.equal(receiver.outcome, 'OPENED');
      const forged = forgedExecutionAuthority(intentIdForHarnessObject());
      assert.throws(
        () =>
          postReyBeamOfflineSettlementJournal(runtime.ledger, {
            idempotencyKey: forged.idempotencyKey,
            executionAuthority: {
              authorityId: forged.authorityId,
              actionType: forged.actionType,
              accountId: forged.accountId,
              intentId: forged.intentId,
              idempotencyKey: forged.idempotencyKey,
              amountMinorUnits: forged.amountMinorUnits,
              amountCurrency: forged.amountCurrency,
              issuedAt: forged.issuedAt,
              expiresAt: forged.expiresAt,
              signature: forged.signature,
            },
            actionType: forged.actionType,
            evidenceRecordId: 'ev_gating_journal',
            sourceAccountId: asAccountId('acct_gating_sender'),
            destinationAccountId: asAccountId('acct_gating_recipient'),
            amount: Money.fromMinorUnits(1n, 'USD'),
          }),
        (error: unknown) => error instanceof LedgerInvariantError && error.invariant === 'AUTHORITY',
      );
      assert.equal(runtime.ledger.listJournals().length, 0);
    });
  });

  describe('settleOfflineTransferThroughKernel direct authority guards', () => {
    it('rejects ALLOW with a mismatched forged authority before posting', () => {
      const harness = createPortHarness();
      const object = fixtureSettlementObject();
      const intentId = intentIdForHarnessObject();
      const ports = {
        ...harness.ports,
        submitOfflineTransferSettlement: (input: Parameters<typeof harness.ports.submitOfflineTransferSettlement>[0]) => {
          const base = harness.ports.submitOfflineTransferSettlement(input);
          return Object.freeze({
            ...base,
            status: 'ALLOW' as const,
            executionAuthority: forgedExecutionAuthority(intentId),
          } satisfies ReyBeamKernelSettlementDecision);
        },
      };
      const result = settleOfflineTransferThroughKernel({
        object,
        context: harness.context,
        facts: harness.facts,
        ports,
        stampKey: HARNESS_STAMP_KEY,
      });
      assert.equal(result.kind, 'refused');
      assert.equal(harness.journalPosts.count, 0);
    });
  });
});