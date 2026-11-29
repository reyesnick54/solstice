import { peiObjectCommitment } from './crypto.ts';
import type { PeiConsumptionLedger, PeiConsumptionRecord, ProofOfEconomicIntent } from './types.ts';

export type ConsumeInstructionInput = {
  readonly proof: ProofOfEconomicIntent;
  readonly ledger: PeiConsumptionLedger;
  readonly amountMinor: string;
  readonly nowUtc: string;
  readonly executionRef: string | null;
};

export type ConsumeInstructionResult =
  | { readonly ok: true; readonly record: PeiConsumptionRecord; readonly ledger: PeiConsumptionLedger }
  | { readonly ok: false; readonly reason: string };

function parseBig(value: string): bigint {
  if (!/^\d+$/.test(value)) {
    throw new TypeError('expected decimal integer string');
  }
  return BigInt(value);
}

export function tryConsumeInstruction(input: ConsumeInstructionInput): ConsumeInstructionResult {
  const { proof, amountMinor, nowUtc, executionRef } = input;
  let ledger = input.ledger;

  if (ledger.revoked) {
    return Object.freeze({ ok: false, reason: 'INSTRUCTION_REVOKED' });
  }
  if (ledger.expiredAt !== null && Date.parse(nowUtc) > Date.parse(ledger.expiredAt)) {
    return Object.freeze({ ok: false, reason: 'INSTRUCTION_EXPIRED' });
  }

  if (proof.consumptionMode === 'SINGLE_USE') {
    if (ledger.consumedCount !== '0') {
      return Object.freeze({ ok: false, reason: 'SINGLE_USE_ALREADY_CONSUMED' });
    }
  }

  if (proof.consumptionMode === 'BOUNDED_MULTI_USE' && ledger.limit !== null) {
    const nextCount = parseBig(ledger.consumedCount) + 1n;
    if (nextCount > parseBig(ledger.limit)) {
      return Object.freeze({ ok: false, reason: 'MULTI_USE_LIMIT_EXCEEDED' });
    }
  }

  const nextAmount = parseBig(ledger.consumedAmountMinor) + parseBig(amountMinor);
  if (ledger.limit !== null && proof.consumptionMode === 'PARTIAL_FULFILLMENT') {
    if (nextAmount > parseBig(ledger.limit)) {
      return Object.freeze({ ok: false, reason: 'AGGREGATE_LIMIT_EXCEEDED' });
    }
  }

  const consumptionId = peiObjectCommitment('SFF_PROOF_OF_ECONOMIC_INTENT_V1', {
    kind: 'CONSUMPTION_ID',
    proofId: proof.proofId,
    nonce: proof.replay.nonce,
    consumedAt: nowUtc,
    amountMinor,
  }).slice(0, 24);

  const remainingUses =
    proof.consumptionMode === 'BOUNDED_MULTI_USE' && ledger.limit !== null
      ? (parseBig(ledger.limit) - parseBig(ledger.consumedCount) - 1n).toString()
      : proof.consumptionMode === 'SINGLE_USE'
        ? '0'
        : null;

  const record: PeiConsumptionRecord = Object.freeze({
    proofId: proof.proofId,
    consumptionId,
    consumedAt: nowUtc,
    amountMinor,
    remainingUses,
    executionRef,
    cancelled: false,
  });

  ledger = Object.freeze({
    ...ledger,
    consumedCount: (parseBig(ledger.consumedCount) + 1n).toString(),
    consumedAmountMinor: nextAmount.toString(),
  });

  return Object.freeze({ ok: true, record, ledger });
}