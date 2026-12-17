import { asAccountId } from '../../../packages/domain/src/account.ts';
import { Money } from '../../../packages/money/src/money.ts';
import { asIntentId } from '../../../packages/permissions/src/action-intent.ts';
import type { ExecutionAuthority } from '../../../packages/permissions/src/execution-authority.ts';
import {
  REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
  type ReyBeamOfflineTransferSettlementPorts,
  type ReyBeamRecordedExecutionAuthority,
} from '../../../packages/reybeam/src/settlement/offline-transfer.ts';
import type { SimulationRuntime } from './runtime.ts';
import { postReyBeamOfflineSettlementJournal } from './money-movement.ts';

export function createReyBeamKernelSettlementPorts(runtime: SimulationRuntime): ReyBeamOfflineTransferSettlementPorts {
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
      const journal = postReyBeamOfflineSettlementJournal(runtime.ledger, {
        idempotencyKey: authority.idempotencyKey,
        executionAuthority,
        actionType: intent.actionType,
        evidenceRecordId,
        sourceAccountId: asAccountId(payload.sender_account_id),
        destinationAccountId: asAccountId(payload.recipient_account_id),
        amount,
      });
      return Object.freeze({ journalId: journal.id });
    },
  };
}

export { REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE };