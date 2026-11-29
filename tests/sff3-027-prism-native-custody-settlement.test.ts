import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { asUtcInstant } from '../packages/domain/src/time.ts';
import type { NativeCustodyChainPort } from '../packages/sunrey-chain/src/native-custody/port.ts';
import { evaluateClosedNativeAdmission } from '../packages/sunrey-chain/src/closed-native-economy/admission.ts';
import {
  PRISM_NATIVE_CUSTODY_SETTLEMENT_CAPABILITY,
  NATIVE_SETTLEMENT_MODES,
  createPrismNativeSettlementCoordinator,
  createInMemoryPrismFiatLiquidityPort,
  createInMemoryPrismNativeDvpPort,
  recognizeNativeCustodyDeposit,
  evaluateNativeWithdrawalControls,
  reconcileCustodyNativeAssets,
  buildNativeAssetSettlementInstruction,
  detectDoubleCountViolations,
  type AuthorityMapSnapshot,
  type BuildNativeAssetSettlementInstructionInput,
  type AuthorityLayerBalance,
} from '../packages/payments/src/prism-native-custody-settlement/index.ts';

const ROOT = join(import.meta.dirname, '..');
const NOW = asUtcInstant('2026-11-29T04:00:00.000Z');

function instruction(
  overrides: Partial<BuildNativeAssetSettlementInstructionInput> = {},
): BuildNativeAssetSettlementInstructionInput {
  return {
    settlementId: 'set_acc',
    orderRef: 'ord_acc',
    fillRef: overrides.fillRef ?? 'fill_acc',
    buyerRef: 'buyer',
    sellerRef: 'seller',
    nativeAssetId: 'SUNREY_COIN',
    executedNativeQuantity: 2_000_000n,
    fiatConsiderationMinor: 400_00n,
    settlementCurrency: 'USD',
    nativeReservation: {
      reservationId: 'nres',
      assetId: 'SUNREY_COIN',
      quantityScaled: 2_000_000n,
      ownerRef: 'seller',
      purpose: 'EXCHANGE_FILL' as const,
    },
    fiatReservation: {
      reservationId: 'fres',
      currency: 'USD',
      amountMinor: 400_00n,
      ownerRef: 'buyer',
    },
    custodyAuthorization: {
      authorizationId: 'auth',
      custodyVaultRef: 'vault',
      signingBoundary: 'QUALIFIED_KMS_OR_HSM' as const,
      unrestrictedPrivateKeyAccess: false as const,
    },
    applicablePolicyRef: 'policy',
    finalityRequirement: 'BFT_FINALIZED' as const,
    settlementMode: overrides.settlementMode ?? 'NATIVE_ON_CHAIN_WALLET',
    ...overrides,
  };
}

function map(): AuthorityMapSnapshot {
  return Object.freeze({
    schema: 'sunrey.prism.native-authority-map.v1',
    capturedAt: NOW,
    layers: Object.freeze([
      {
        layer: 'CUSTODY_CONTROLLED_ON_CHAIN',
        assetId: 'SUNREY_COIN',
        quantityScaled: 20_000_000n,
        ownerRef: 'custody_pool',
        segregated: true,
      },
      {
        layer: 'MARKET_MAKER_INVENTORY',
        assetId: 'SUNREY_COIN',
        quantityScaled: 10_000_000n,
        ownerRef: 'seller',
        segregated: true,
      },
    ] satisfies readonly AuthorityLayerBalance[]),
  });
}

describe('SFF3-027 — PRISM native asset custody and Exchange settlement', () => {
  it('acceptance posture and documentation', () => {
    assert.equal(PRISM_NATIVE_CUSTODY_SETTLEMENT_CAPABILITY.environment, 'simulation');
    assert.equal(PRISM_NATIVE_CUSTODY_SETTLEMENT_CAPABILITY.productionActivated, false);
    assert.equal(
      existsSync(join(ROOT, 'docs/payments/sff3-027-prism-native-custody-settlement.md')),
      true,
    );
    assert.ok(NATIVE_SETTLEMENT_MODES.includes('INTERNAL_CUSTODIAL_ENTITLEMENT'));
    assert.ok(NATIVE_SETTLEMENT_MODES.includes('INSTITUTIONAL_CUSTODY'));
  });

  it('scenario B — MR sale against funded fiat', () => {
    const native = createInMemoryPrismNativeDvpPort(
      new Map([['seller::MOONREY_COIN', 8_000_000n], ['buyer::USD', 1_000_00n]]),
    );
    const fiat = createInMemoryPrismFiatLiquidityPort(new Map([['buyer::USD', 1_000_00n]]));
    const coordinator = createPrismNativeSettlementCoordinator({ nativePort: native, fiatPort: fiat });
    const fill = coordinator.settleFill({
      instruction: instruction({
        nativeAssetId: 'MOONREY_COIN',
        nativeReservation: {
          reservationId: 'nres_mr',
          assetId: 'MOONREY_COIN',
          quantityScaled: 2_000_000n,
          ownerRef: 'seller',
          purpose: 'EXCHANGE_FILL',
        },
      }),
      remainingOrderQuantity: 6_000_000n,
      authorityMap: map(),
      at: NOW,
    });
    assert.equal(fill.settlementStatus, 'COMPLETED');
    assert.equal(fill.considerationSettledMinor, 400_00n);
  });

  it('scenario G — partial order execution tracks remainder', () => {
    const native = createInMemoryPrismNativeDvpPort(
      new Map([['seller::SUNREY_COIN', 10_000_000n], ['buyer::USD', 2_000_00n]]),
    );
    const fiat = createInMemoryPrismFiatLiquidityPort(new Map([['buyer::USD', 2_000_00n]]));
    const coordinator = createPrismNativeSettlementCoordinator({ nativePort: native, fiatPort: fiat });
    const fill = coordinator.settleFill({
      instruction: instruction({ fillRef: 'fill_partial', executedNativeQuantity: 3_000_000n }),
      remainingOrderQuantity: 10_000_000n,
      authorityMap: map(),
      at: NOW,
    });
    assert.equal(fill.remainingOrderQuantity, 7_000_000n);
  });

  it('scenario H — reserved asset oversell rejected', () => {
    const native = createInMemoryPrismNativeDvpPort(new Map([['seller::SUNREY_COIN', 1_000_000n]]));
    const fiat = createInMemoryPrismFiatLiquidityPort(new Map([['buyer::USD', 500_00n]]));
    const coordinator = createPrismNativeSettlementCoordinator({ nativePort: native, fiatPort: fiat });
    const fill = coordinator.settleFill({
      instruction: instruction({ executedNativeQuantity: 5_000_000n }),
      remainingOrderQuantity: 5_000_000n,
      authorityMap: map(),
      at: NOW,
    });
    assert.equal(fill.settlementStatus, 'FAILED');
  });

  it('scenario I — custody shortfall surfaces reconciliation', () => {
    const report = reconcileCustodyNativeAssets({
      snapshot: map(),
      customerLiabilities: 25_000_000n,
      custodyControlledAssets: 20_000_000n,
      pendingOutbound: 0n,
      treasuryInventory: 0n,
      marketMakerInventory: 5_000_000n,
    });
    assert.equal(report.matched, false);
    assert.equal(report.status, 'SHORTFALL');
  });

  it('scenario J — fake external SR token deposit rejected', () => {
    const admission = evaluateClosedNativeAdmission({
      action: 'PRISM_SETTLEMENT',
      identity: {
        issuerId: 'scam',
        externalNetwork: 'eth',
        contractAddress: '0xdead',
        declaredSymbol: 'SR',
      },
      marketFamily: 'DIGITAL_ASSET',
    });
    assert.equal(admission.allowed, false);
    const stubChain: NativeCustodyChainPort = {
      mode: 'SIMULATION_ONLY',
      networkId: 'sunrey-sim',
      chainId: 'sunrey-chain-sim',
      addressFromPublicKey: () => 'addr',
      holding: () => 0n,
      submit: () => ({ kind: 'SUBMITTED', txId: 'tx_fake' }),
      queryByTxId: () => ({ kind: 'NOT_FOUND' }),
      discoverUnknown: () => ({ kind: 'NOT_FOUND' }),
      finalizeNextBlock: () => ({
        height: 1n,
        blockId: 'b1',
        finalized: true,
        validatorVotes: [],
        transactions: [],
      }),
      latestFinalizedHeight: () => 0n,
      getFinalizedBlock: () => null,
      listFinalizedBlocks: () => [],
      fundDevelopment: () => ({
        height: 1n,
        blockId: 'b1',
        finalized: true,
        validatorVotes: [],
        transactions: [],
      }),
    };
    const decision = recognizeNativeCustodyDeposit(
      stubChain,
      {
        txId: 'tx_fake',
        externalImpersonator: {
          issuerId: 'scam',
          externalNetwork: 'eth',
          contractAddress: '0xdead',
          declaredSymbol: 'SR',
        },
        verification: {
          expectedChainId: stubChain.chainId,
          expectedNetworkId: stubChain.networkId,
          expectedAssetId: 'SUNREY_COIN',
          expectedSender: 'scam',
          expectedRecipient: 'vault',
          expectedQuantity: 1n,
          expectedNonce: 0n,
          txId: 'tx_fake',
          requiredFinality: 'BFT_FINALIZED',
        },
      },
      new Set(),
    );
    assert.equal(decision.credited, false);
    assert.equal(decision.code, 'FAKE_TOKEN');
  });

  it('scenario D — withdrawal requires full control chain', () => {
    const built = buildNativeAssetSettlementInstruction({
      ...instruction(),
      settlementMode: 'CUSTODY_TO_WALLET_WITHDRAWAL',
    });
    const denied = evaluateNativeWithdrawalControls({
      instruction: built,
      destinationAddress: 'sr1qdestination',
      walletOwnerVerified: true,
      availableNativeQuantity: 2_000_000n,
      complianceCleared: true,
      executionAuthorityPresent: false,
      feeDisclosedMinor: 10n,
      reservationCreated: true,
      chainSubmissionRef: 'tx_withdraw',
      finalitySatisfied: true,
      reconciliationMatched: true,
    });
    assert.equal(denied.allowed, false);
    assert.equal(denied.code, 'EXECUTION_AUTHORITY_REQUIRED');
  });

  it('authority map detects double counting', () => {
    const badMap: AuthorityMapSnapshot = Object.freeze({
      schema: 'sunrey.prism.native-authority-map.v1',
      capturedAt: NOW,
      layers: Object.freeze([
        {
          layer: 'NATIVE_BLOCKCHAIN_BALANCE',
          assetId: 'SUNREY_COIN',
          quantityScaled: 5n,
          ownerRef: 'cust_a',
          segregated: true,
        },
        {
          layer: 'CUSTODIAL_CUSTOMER_ENTITLEMENT',
          assetId: 'SUNREY_COIN',
          quantityScaled: 5n,
          ownerRef: 'cust_a',
          segregated: true,
        },
      ] satisfies readonly AuthorityLayerBalance[]),
    });
    assert.equal(detectDoubleCountViolations(badMap).length, 1);
  });
});