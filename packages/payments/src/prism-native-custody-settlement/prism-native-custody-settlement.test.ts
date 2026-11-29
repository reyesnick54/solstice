import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

const NOW = '2026-11-29T04:00:00.000Z';
import { PRISM_NATIVE_CUSTODY_SETTLEMENT_CAPABILITY } from './constants.ts';
import {
  buildNativeAssetSettlementInstruction,
  verifyNativeAssetSettlementInstruction,
} from './instruction.ts';
import type { AuthorityLayerBalance } from './authority-map.ts';
import { createPrismNativeSettlementCoordinator } from './coordinator.ts';
import { createInMemoryPrismFiatLiquidityPort, createInMemoryPrismNativeDvpPort } from './simulator.ts';
import type { AuthorityMapSnapshot } from './authority-map.ts';
import { mapPrismFillToConsumerBffView } from './consumer-bff.ts';
import { assertSettlementDoesNotMutateNativeSupply } from './verification.ts';

function baseInstructionInput(overrides: Partial<Parameters<typeof buildNativeAssetSettlementInstruction>[0]> = {}) {
  return {
    settlementId: overrides.settlementId ?? 'set_001',
    orderRef: overrides.orderRef ?? 'ord_001',
    fillRef: overrides.fillRef ?? 'fill_001',
    buyerRef: overrides.buyerRef ?? 'buyer_a',
    sellerRef: overrides.sellerRef ?? 'seller_mm',
    nativeAssetId: 'SUNREY_COIN',
    executedNativeQuantity: overrides.executedNativeQuantity ?? 1_000_000n,
    fiatConsiderationMinor: overrides.fiatConsiderationMinor ?? 200_00n,
    settlementCurrency: 'USD',
    nativeReservation: {
      reservationId: 'nres_001',
      assetId: 'SUNREY_COIN',
      quantityScaled: overrides.executedNativeQuantity ?? 1_000_000n,
      ownerRef: overrides.sellerRef ?? 'seller_mm',
      purpose: 'EXCHANGE_FILL' as const,
    },
    fiatReservation: {
      reservationId: 'fres_001',
      currency: 'USD',
      amountMinor: overrides.fiatConsiderationMinor ?? 200_00n,
      ownerRef: overrides.buyerRef ?? 'buyer_a',
    },
    custodyAuthorization: {
      authorizationId: 'cust_auth_001',
      custodyVaultRef: 'vault_seller',
      signingBoundary: 'QUALIFIED_KMS_OR_HSM' as const,
      unrestrictedPrivateKeyAccess: false as const,
    },
    applicablePolicyRef: 'sunrey.prism.native-settlement-policy.v1',
    finalityRequirement: 'INTERNAL_ENTITLEMENT' as const,
    settlementMode: overrides.settlementMode ?? ('INTERNAL_CUSTODIAL_ENTITLEMENT' as const),
    ...overrides,
  };
}

function authoritySnapshot(): AuthorityMapSnapshot {
  return Object.freeze({
    schema: 'sunrey.prism.native-authority-map.v1',
    capturedAt: NOW,
    layers: Object.freeze([
      {
        layer: 'MARKET_MAKER_INVENTORY',
        assetId: 'SUNREY_COIN',
        quantityScaled: 10_000_000n,
        ownerRef: 'seller_mm',
        segregated: true,
      },
      {
        layer: 'CUSTODIAL_CUSTOMER_ENTITLEMENT',
        assetId: 'SUNREY_COIN',
        quantityScaled: 0n,
        ownerRef: 'buyer_a',
        segregated: true,
      },
    ] satisfies readonly AuthorityLayerBalance[]),
  });
}

describe('PRISM native custody settlement module', () => {
  it('keeps simulation posture without supply mutation', () => {
    assert.equal(PRISM_NATIVE_CUSTODY_SETTLEMENT_CAPABILITY.environment, 'simulation');
    assert.equal(PRISM_NATIVE_CUSTODY_SETTLEMENT_CAPABILITY.mayMutateNativeSupply, false);
    assert.equal(assertSettlementDoesNotMutateNativeSupply().mutatesSupply, false);
  });

  it('builds verifiable settlement instructions', () => {
    const instruction = buildNativeAssetSettlementInstruction(baseInstructionInput());
    assert.equal(verifyNativeAssetSettlementInstruction(instruction), true);
    assert.ok(instruction.settlementCapsuleRef.length > 0);
  });

  it('scenario A — SR purchase from market inventory', () => {
    const native = createInMemoryPrismNativeDvpPort(
      new Map([
        ['seller_mm::SUNREY_COIN', 5_000_000n],
        ['buyer_a::USD', 500_00n],
      ]),
    );
    const fiat = createInMemoryPrismFiatLiquidityPort(new Map([['buyer_a::USD', 500_00n]]));
    const coordinator = createPrismNativeSettlementCoordinator({ nativePort: native, fiatPort: fiat });
    const fill = coordinator.settleFill({
      instruction: baseInstructionInput({ fillRef: 'fill_a' }),
      remainingOrderQuantity: 5_000_000n,
      authorityMap: authoritySnapshot(),
      at: NOW,
    });
    assert.equal(fill.settlementStatus, 'COMPLETED');
    assert.equal(fill.quantityDelivered, 1_000_000n);
    assert.equal(native.balances.get('buyer_a::SUNREY_COIN'), 1_000_000n);
  });

  it('scenario F — duplicate fill notification', () => {
    const native = createInMemoryPrismNativeDvpPort(
      new Map([['seller_mm::SUNREY_COIN', 5_000_000n], ['buyer_a::USD', 500_00n]]),
    );
    const fiat = createInMemoryPrismFiatLiquidityPort(new Map([['buyer_a::USD', 500_00n]]));
    const coordinator = createPrismNativeSettlementCoordinator({ nativePort: native, fiatPort: fiat });
    coordinator.settleFill({
      instruction: baseInstructionInput({ fillRef: 'fill_dup' }),
      remainingOrderQuantity: 5_000_000n,
      authorityMap: authoritySnapshot(),
      at: NOW,
    });
    const dup = coordinator.settleFill({
      instruction: baseInstructionInput({ fillRef: 'fill_dup' }),
      remainingOrderQuantity: 4_000_000n,
      authorityMap: authoritySnapshot(),
      at: NOW,
    });
    assert.equal(dup.duplicateFillBlocked, true);
    assert.equal(dup.quantityDelivered, 0n);
  });

  it('consumer BFF view is not frontend-authoritative', () => {
    const native = createInMemoryPrismNativeDvpPort(
      new Map([['seller_mm::SUNREY_COIN', 5_000_000n], ['buyer_a::USD', 500_00n]]),
    );
    const fiat = createInMemoryPrismFiatLiquidityPort(new Map([['buyer_a::USD', 500_00n]]));
    const coordinator = createPrismNativeSettlementCoordinator({ nativePort: native, fiatPort: fiat });
    const fill = coordinator.settleFill({
      instruction: baseInstructionInput({ fillRef: 'fill_bff' }),
      remainingOrderQuantity: 5_000_000n,
      authorityMap: authoritySnapshot(),
      at: NOW,
    });
    const view = mapPrismFillToConsumerBffView({
      fill,
      currency: 'USD',
      balanceAuthority: 'CUSTODY_ENTITLEMENT',
    });
    assert.equal(view.frontendAuthoritativeBalance, false);
    assert.equal(view.status, 'SETTLED');
  });

  it('rehydrates store after worker crash', () => {
    const native = createInMemoryPrismNativeDvpPort(
      new Map([['seller_mm::SUNREY_COIN', 5_000_000n], ['buyer_a::USD', 500_00n]]),
    );
    const fiat = createInMemoryPrismFiatLiquidityPort(new Map([['buyer_a::USD', 500_00n]]));
    const coordinator = createPrismNativeSettlementCoordinator({ nativePort: native, fiatPort: fiat });
    coordinator.settleFill({
      instruction: baseInstructionInput({ fillRef: 'fill_resume' }),
      remainingOrderQuantity: 5_000_000n,
      authorityMap: authoritySnapshot(),
      at: NOW,
    });
    const snapshot = coordinator.exportState();
    const resumed = createPrismNativeSettlementCoordinator({ nativePort: native, fiatPort: fiat });
    resumed.resumeFromExport(snapshot);
    assert.equal(resumed.store.fillRefsSeen.has('fill_resume'), true);
  });
});