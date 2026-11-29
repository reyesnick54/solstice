import { createHash } from 'node:crypto';

import { isOk } from './ports.ts';

function settlementCapsuleCommitmentId(settlementId: string, selectedOptionId: string): string {
  return createHash('sha256').update(`SFF_SETTLEMENT_CAPSULE_V1:${settlementId}:${selectedOptionId}`).digest('hex').slice(0, 32);
}
import { buildNativeAssetSettlementInstruction, verifyNativeAssetSettlementInstruction } from './instruction.ts';
import type { BuildNativeAssetSettlementInstructionInput } from './instruction.ts';
import { assertSettlementDoesNotMutateNativeSupply } from './verification.ts';
import { bindAscReconciliationEvidence } from './asc-bridge.ts';
import { reconcileCustodyNativeAssets } from './reconciliation.ts';
import { classifySettlementRecovery, resumeInterruptedSettlement } from './recovery.ts';
import { NativeSettlementMonitor } from './monitoring.ts';
import type { PrismFiatLiquidityPort, PrismNativeDvpPort } from './ports.ts';
import {
  createPrismNativeSettlementStore,
  exportPrismNativeSettlementStore,
  rehydratePrismNativeSettlementStore,
  type PrismNativeSettlementStore,
} from './store.ts';
import type { AuthorityMapSnapshot } from './authority-map.ts';
import type { PerFillFinancialSettlement } from './types.ts';

export type PrismNativeSettlementCoordinator = {
  readonly store: PrismNativeSettlementStore;
  readonly monitor: NativeSettlementMonitor;
  submitInstruction(input: BuildNativeAssetSettlementInstructionInput): {
    readonly ok: true;
    readonly instruction: ReturnType<typeof buildNativeAssetSettlementInstruction>;
  } | { readonly ok: false; readonly code: string };
  settleFill(input: {
    readonly instruction: BuildNativeAssetSettlementInstructionInput;
    readonly remainingOrderQuantity: bigint;
    readonly ascCertificateId?: string | null;
    readonly authorityMap: AuthorityMapSnapshot;
    readonly at: string;
  }): PerFillFinancialSettlement;
  exportState(): ReturnType<typeof exportPrismNativeSettlementStore>;
  resumeFromExport(snapshot: Parameters<typeof rehydratePrismNativeSettlementStore>[0]): void;
};

export type PrismNativeSettlementDeps = {
  readonly nativePort: PrismNativeDvpPort;
  readonly fiatPort: PrismFiatLiquidityPort;
  readonly monitor?: NativeSettlementMonitor;
  readonly store?: PrismNativeSettlementStore;
};

export function createPrismNativeSettlementCoordinator(
  deps: PrismNativeSettlementDeps,
): PrismNativeSettlementCoordinator {
  const store = deps.store ?? createPrismNativeSettlementStore();
  const monitor = deps.monitor ?? new NativeSettlementMonitor();
  assertSettlementDoesNotMutateNativeSupply();

  const submitInstruction = (input: BuildNativeAssetSettlementInstructionInput) => {
    const instruction = buildNativeAssetSettlementInstruction(input);
    if (!verifyNativeAssetSettlementInstruction(instruction)) {
      return { ok: false as const, code: 'INSTRUCTION_COMMITMENT_INVALID' };
    }
    store.instructions.set(instruction.settlementId, instruction);
    return { ok: true as const, instruction };
  };

  const settleFill = (input: {
    readonly instruction: BuildNativeAssetSettlementInstructionInput;
    readonly remainingOrderQuantity: bigint;
    readonly ascCertificateId?: string | null;
    readonly authorityMap: AuthorityMapSnapshot;
    readonly at: string;
  }): PerFillFinancialSettlement => {
    void input.at;
    const built = buildNativeAssetSettlementInstruction(input.instruction);
    store.instructions.set(built.settlementId, built);

    if (store.fillRefsSeen.has(built.fillRef)) {
      const duplicate: PerFillFinancialSettlement = Object.freeze({
        fillRef: built.fillRef,
        settlementId: built.settlementId,
        quantityDelivered: 0n,
        considerationSettledMinor: 0n,
        feesSettledMinor: 0n,
        remainingOrderQuantity: input.remainingOrderQuantity,
        remainingNativeReservation: built.nativeReservation.quantityScaled,
        remainingFiatReservation: built.fiatReservation.amountMinor,
        settlementStatus: 'FAILED',
        reconciliationStatus: 'MATCHED',
        duplicateFillBlocked: true,
      });
      const recovery = classifySettlementRecovery({
        settlementId: built.settlementId,
        fiatLegComplete: false,
        nativeDelivered: false,
        nativeReservationOk: true,
        chainSubmissionTimedOut: false,
        txResultUnknown: false,
        workerCrashed: false,
        reconciliationMismatch: false,
        duplicateFill: true,
        chainUnavailable: false,
      });
      if (recovery) {
        store.recoveryCases.set(recovery.recoveryId, recovery);
      }
      monitor.recordFill(duplicate);
      return duplicate;
    }

    const mode = built.settlementMode;
    const feeTotal = built.feeObligations.reduce((sum, f) => sum + f.feeMinorUnits, 0n);

    const hold = deps.nativePort.hold({
      lockId: built.nativeReservation.reservationId,
      owner: built.sellerRef,
      assetId: built.nativeAssetId,
      quantityScaled: built.executedNativeQuantity,
    });

    if (!isOk(hold)) {
      const failed = buildFailedFill(built, input.remainingOrderQuantity, 'NATIVE_RESERVATION_FAILURE', hold.error.code);
      recordRecovery(store, monitor, built.settlementId, {
        nativeReservationOk: false,
      });
      return failed;
    }

    const fiatReserved = deps.fiatPort.reserve({
      reservationId: built.fiatReservation.reservationId,
      ownerRef: built.buyerRef,
      currency: built.settlementCurrency,
      amountMinor: built.fiatConsiderationMinor + feeTotal,
    });
    if (!isOk(fiatReserved)) {
      deps.nativePort.release(built.nativeReservation.reservationId);
      const failed = buildFailedFill(built, input.remainingOrderQuantity, 'FIAT_RESERVATION_FAILURE', fiatReserved.error.code);
      return failed;
    }

    const sameAuthority = mode === 'INTERNAL_CUSTODIAL_ENTITLEMENT';
    let delivered = false;
    let consideration = 0n;

    if (sameAuthority) {
      const dvp = deps.nativePort.atomicDeliveryVersusPayment({
        assetSender: built.sellerRef,
        assetRecipient: built.buyerRef,
        assetId: built.nativeAssetId,
        assetQuantity: built.executedNativeQuantity,
        contraSender: built.buyerRef,
        contraRecipient: built.sellerRef,
        contraAssetId: built.settlementCurrency,
        contraQuantity: built.fiatConsiderationMinor,
      });
      if (isOk(dvp)) {
        delivered = true;
        consideration = built.fiatConsiderationMinor;
        deps.fiatPort.settle({
          reservationId: built.fiatReservation.reservationId,
          fromRef: built.buyerRef,
          toRef: built.sellerRef,
          amountMinor: built.fiatConsiderationMinor,
        });
      }
    } else {
      const capsule = settlementCapsuleCommitmentId(
        built.settlementId,
        `opt:${built.settlementId}:native_dvp`,
      );
      store.atlasCapsuleRefs.set(built.settlementId, capsule);
      const xfer = deps.nativePort.transfer({
        sender: built.sellerRef,
        recipient: built.buyerRef,
        assetId: built.nativeAssetId,
        quantityScaled: built.executedNativeQuantity,
      });
      const fiat = deps.fiatPort.settle({
        reservationId: built.fiatReservation.reservationId,
        fromRef: built.buyerRef,
        toRef: built.sellerRef,
        amountMinor: built.fiatConsiderationMinor,
      });
      delivered = isOk(xfer);
      consideration = isOk(fiat) ? built.fiatConsiderationMinor : 0n;
      if (delivered !== (consideration > 0n)) {
        recordRecovery(store, monitor, built.settlementId, {
          fiatLegComplete: consideration > 0n,
          nativeDelivered: delivered,
        });
      }
    }

    const recon = reconcileCustodyNativeAssets({
      snapshot: input.authorityMap,
      customerLiabilities: built.executedNativeQuantity,
      custodyControlledAssets: built.executedNativeQuantity,
      pendingOutbound: 0n,
      treasuryInventory: 0n,
      marketMakerInventory: 0n,
    });

    const remainingOrder = input.remainingOrderQuantity - built.executedNativeQuantity;
    const fill: PerFillFinancialSettlement = Object.freeze({
      fillRef: built.fillRef,
      settlementId: built.settlementId,
      quantityDelivered: delivered ? built.executedNativeQuantity : 0n,
      considerationSettledMinor: consideration,
      feesSettledMinor: delivered ? feeTotal : 0n,
      remainingOrderQuantity: remainingOrder < 0n ? 0n : remainingOrder,
      remainingNativeReservation: delivered ? 0n : built.nativeReservation.quantityScaled,
      remainingFiatReservation: delivered ? 0n : built.fiatReservation.amountMinor,
      settlementStatus: delivered && recon.matched ? 'COMPLETED' : delivered ? 'DELIVERED' : 'REQUIRES_RECOVERY',
      reconciliationStatus: recon.status,
      duplicateFillBlocked: false,
    });

    if (fill.settlementStatus === 'COMPLETED') {
      store.fillRefsSeen.add(built.fillRef);
      bindAscReconciliationEvidence({
        instruction: built,
        fill,
        ascCertificateId: input.ascCertificateId ?? null,
      });
    }

    if (!recon.matched) {
      recordRecovery(store, monitor, built.settlementId, { reconciliationMismatch: true });
    }

    const recovery = classifySettlementRecovery({
      settlementId: built.settlementId,
      fiatLegComplete: consideration > 0n,
      nativeDelivered: delivered,
      nativeReservationOk: true,
      chainSubmissionTimedOut: false,
      txResultUnknown: false,
      workerCrashed: false,
      reconciliationMismatch: !recon.matched,
      duplicateFill: false,
      chainUnavailable: false,
    });
    if (recovery) {
      store.recoveryCases.set(recovery.recoveryId, recovery);
    }
    const resumed = recovery
      ? resumeInterruptedSettlement({ settlementStatus: fill.settlementStatus }, recovery)
      : { settlementStatus: fill.settlementStatus };

    const finalFill: PerFillFinancialSettlement =
      resumed.settlementStatus !== fill.settlementStatus
        ? Object.freeze({ ...fill, settlementStatus: resumed.settlementStatus })
        : fill;

    store.fills.set(finalFill.fillRef, finalFill);
    monitor.recordFill(finalFill);
    return finalFill;
  };

  return Object.freeze({
    store,
    monitor,
    submitInstruction,
    settleFill,
    exportState: () => exportPrismNativeSettlementStore(store),
    resumeFromExport: (snapshot) => {
      const next = rehydratePrismNativeSettlementStore(snapshot);
      store.instructions.clear();
      store.fills.clear();
      store.fillRefsSeen.clear();
      store.recoveryCases.clear();
      store.seenChainTxIds.clear();
      store.atlasCapsuleRefs.clear();
      for (const [k, v] of next.instructions) {
        store.instructions.set(k, v);
      }
      for (const [k, v] of next.fills) {
        store.fills.set(k, v);
      }
      for (const v of next.fillRefsSeen) {
        store.fillRefsSeen.add(v);
      }
      for (const [k, v] of next.recoveryCases) {
        store.recoveryCases.set(k, v);
      }
      for (const v of next.seenChainTxIds) {
        store.seenChainTxIds.add(v);
      }
    },
  });
}

function buildFailedFill(
  built: ReturnType<typeof buildNativeAssetSettlementInstruction>,
  remainingOrderQuantity: bigint,
  _reason: string,
  _code: string,
): PerFillFinancialSettlement {
  return Object.freeze({
    fillRef: built.fillRef,
    settlementId: built.settlementId,
    quantityDelivered: 0n,
    considerationSettledMinor: 0n,
    feesSettledMinor: 0n,
    remainingOrderQuantity,
    remainingNativeReservation: built.nativeReservation.quantityScaled,
    remainingFiatReservation: built.fiatReservation.amountMinor,
    settlementStatus: 'FAILED',
    reconciliationStatus: 'MATCHED',
    duplicateFillBlocked: false,
  });
}

function recordRecovery(
  store: PrismNativeSettlementStore,
  _monitor: NativeSettlementMonitor,
  settlementId: string,
  flags: Partial<Parameters<typeof classifySettlementRecovery>[0]>,
): void {
  const recovery = classifySettlementRecovery({
    settlementId,
    fiatLegComplete: false,
    nativeDelivered: false,
    nativeReservationOk: true,
    chainSubmissionTimedOut: false,
    txResultUnknown: false,
    workerCrashed: false,
    reconciliationMismatch: false,
    duplicateFill: false,
    chainUnavailable: false,
    ...flags,
  });
  if (recovery) {
    store.recoveryCases.set(recovery.recoveryId, recovery);
  }
}