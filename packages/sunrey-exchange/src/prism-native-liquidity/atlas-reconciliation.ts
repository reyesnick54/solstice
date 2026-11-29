/**
 * ATLAS settlement certificate bridge for native liquidity executions.
 * Reconciliation is evidence-only; no silent book adjustment.
 */
import type { UtcInstant } from '../../../domain/src/time.ts';

export type NativeLiquiditySettlementCertificate = {
  readonly certificateId: string;
  readonly tradeId: string;
  readonly exchangeReconciled: boolean;
  readonly custodyReconciled: boolean;
  readonly ledgerReconciled: boolean;
  readonly at: UtcInstant;
};

export function reconcileNativeLiquiditySettlement(input: {
  readonly certificateId: string;
  readonly tradeId: string;
  readonly exchangeMatched: boolean;
  readonly custodyConfirmed: boolean;
  readonly ledgerPosted: boolean;
  readonly at: UtcInstant;
}): NativeLiquiditySettlementCertificate {
  return Object.freeze({
    certificateId: input.certificateId,
    tradeId: input.tradeId,
    exchangeReconciled: input.exchangeMatched,
    custodyReconciled: input.custodyConfirmed,
    ledgerReconciled: input.ledgerPosted,
    at: input.at,
  });
}

export function settlementFullyReconciled(cert: NativeLiquiditySettlementCertificate): boolean {
  return cert.exchangeReconciled && cert.custodyReconciled && cert.ledgerReconciled;
}