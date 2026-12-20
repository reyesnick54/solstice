import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { evaluateClosedNativeAdmission, refuseForbiddenNativeExchangeAction } from './admission.ts';
import { isNativeTradingAllowlisted } from './allowlist.ts';
import { evaluateDepositMintGuard } from './deposit-guards.ts';
import { evaluateClosedNativeGovernanceChange } from './governance.ts';
import { assertNoSilentCustomerRemoval, quarantineLegacyUnsupportedAsset } from './migration-quarantine.ts';
import { settlementInstrumentUsable, simulationExternalSettlementRegistry } from './settlement-registry.ts';
import { enforceEconomicSeparation, fiatSettlementConsideration } from './separation.ts';
import { NATIVE_TRADING_ALLOWLIST_IDS } from './types.ts';

describe('closed-native-economy', () => {
  it('allowlists registered protocol-native assets only', () => {
    assert.deepEqual([...NATIVE_TRADING_ALLOWLIST_IDS], ['SUNREY_COIN', 'MOONREY_COIN', 'SKYREY_COIN']);
    assert.equal(isNativeTradingAllowlisted('SUNREY_COIN'), true);
    assert.equal(isNativeTradingAllowlisted('SKYREY_COIN'), true);
    assert.equal(isNativeTradingAllowlisted('BTC'), false);
  });

  it('rejects BTC ETH SOL listings', () => {
    for (const symbol of ['BTC', 'ETH', 'SOL'] as const) {
      const decision = evaluateClosedNativeAdmission({
        action: 'LIST_EXTERNAL_CRYPTO',
        identity: {
          issuerId: 'external',
          externalNetwork: symbol.toLowerCase(),
          contractAddress: null,
          declaredSymbol: symbol,
        },
        marketFamily: 'DIGITAL_ASSET',
      });
      assert.equal(decision.allowed, false);
      assert.ok(decision.reasonCodes.includes('PROHIBITED_EXTERNAL_CRYPTOCURRENCY'));
    }
  });

  it('rejects wrapped assets and bridges', () => {
    const wrapped = refuseForbiddenNativeExchangeAction('WRAP_EXTERNAL_AS_SYNTHETIC_NATIVE');
    assert.equal(wrapped.allowed, false);
    const bridge = refuseForbiddenNativeExchangeAction('PERMISSIONLESS_BRIDGE');
    assert.equal(bridge.allowed, false);
  });

  it('rejects external credit of allowlisted native tickers', () => {
    for (const assetId of ['SR', 'SUNREY_COIN', 'MR', 'MOONREY_COIN'] as const) {
      const decision = evaluateClosedNativeAdmission({
        action: 'CREDIT_EXTERNAL_AS_NATIVE_WALLET',
        nativeAssetId: assetId,
      });
      assert.equal(decision.allowed, false);
      assert.ok(decision.reasonCodes.includes('SETTLEMENT_OUTSIDE_PRISM_BOUNDARY'));
    }
  });

  it('blocks deposit-triggered minting', () => {
    const guard = evaluateDepositMintGuard({
      source: 'STABLECOIN_DEPOSIT',
      nativeAssetId: 'SUNREY_COIN',
      confirmationId: 'conf_1',
    });
    assert.equal(guard.mayMintNative, false);
    assert.ok(guard.reasonCodes.includes('DEPOSIT_MINT_FORBIDDEN'));
  });

  it('requires governance for configuration changes', () => {
    const refused = evaluateClosedNativeGovernanceChange({
      configKind: 'ALLOWLIST_AMENDMENT',
      payload: { add: 'BTC' },
    });
    assert.equal(refused.ok, false);
  });

  it('quarantines legacy records without deleting customers', () => {
    const row = quarantineLegacyUnsupportedAsset({
      recordId: 'legacy_1',
      customerId: 'cust_1',
      declaredSymbol: 'BTC',
      declaredNetwork: 'bitcoin',
      priorBalanceScaled: '1000000',
      nowUtc: '2026-01-01T00:00:00.000Z',
    });
    assertNoSilentCustomerRemoval([row]);
    assert.equal(row.status, 'QUARANTINED');
  });

  it('separates fiat settlement from native issuance', () => {
    const fiat = fiatSettlementConsideration('USD');
    assert.equal(fiat.mintsNativeAsset, false);
    const view = enforceEconomicSeparation({
      customerAssetRef: 'cust.alice',
      fiatSettlementAmountMinor: 1000n,
      nativeMarketPriceRef: 'mkt.sunrey_usd',
    });
    assert.equal(view.planesDistinct, true);
  });

  it('marks revoked settlement instruments unusable', () => {
    const revoked = simulationExternalSettlementRegistry().find((row) => row.activationStatus === 'REVOKED');
    assert.ok(revoked);
    assert.equal(settlementInstrumentUsable(revoked!), false);
  });
});