import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { describe, it } from 'node:test';

import { guardNativeWalletCredit } from '../packages/custody/src/closed-native-economy.ts';
import { closedNativeClassificationCatalog } from '../packages/economic-asset-registry/src/closed-native-economy-classification.ts';
import { digitalAssetInstrument, evaluateListingGovernance } from '../packages/sunrey-exchange/src/instruments.ts';
import { guardExchangeApiBypass } from '../packages/sunrey-exchange/src/closed-native-economy/api-guard.ts';
import { evaluateClosedNativeListing, nativePairAllowlisted } from '../packages/sunrey-exchange/src/closed-native-economy/listing.ts';
import { refuseWrappedExternalCrypto } from '../packages/sunrey-chain/src/interop/engine.ts';
import { InteropFailure } from '../packages/sunrey-chain/src/interop/engine.ts';
import { evaluatePrismProviderSettlement } from '../packages/payments/src/prism/boundary.ts';
import {
  MOONREY_COIN_ASSET_ID,
  SUNREY_COIN_NATIVE_ASSET_ID,
  MOONREY_COIN_NATIVE_ASSET_ID,
} from '../packages/sunrey-exchange/src/ids.ts';
import { SUNREY_COIN_ASSET_ID } from '../packages/sunrey-coin/src/ids.ts';

describe('SFF3-003 closed native-asset economic constitution', () => {
  it('documents and implements the constitution under canonical owners', () => {
    assert.equal(
      existsSync('docs/economics/sff3-003-closed-native-asset-economic-constitution.md'),
      true,
    );
    assert.equal(existsSync('packages/sunrey-chain/src/closed-native-economy/index.ts'), true);
    assert.equal(existsSync('packages/economic-constitution'), false);
  });

  it('rejects unauthorized BTC, ETH, and SOL listings', () => {
    for (const symbol of ['BTC', 'ETH', 'SOL'] as const) {
      const instrument = digitalAssetInstrument({
        instrumentId: `instrument:${symbol.toLowerCase()}-unauthorized`,
        nativeAssetId: symbol,
        issuer: 'external-issuer',
        settlementAssets: ['SIMULATION_USD'],
      });
      const governance = evaluateListingGovernance(instrument);
      assert.equal(governance.accepted, false);
      assert.ok(governance.reasonCodes.includes('CLOSED_NATIVE_ECONOMY_DENIED'));
    }
  });

  it('rejects external token contract spoofing and ticker impersonation', () => {
    const spoof = digitalAssetInstrument({
      instrumentId: 'instrument:0xdead_beef_sunrey_spoof',
      nativeAssetId: 'SR',
      issuer: 'spoof-issuer',
      settlementAssets: ['SIMULATION_USD'],
    });
    const decision = evaluateClosedNativeListing(spoof);
    assert.equal(decision.allowed, false);
    assert.ok(decision.reasonCodes.includes('TICKER_IMPERSONATION') || decision.reasonCodes.includes('CONTRACT_SPOOF'));
  });

  it('rejects unauthorized wrapped asset creation', () => {
    const wrapped = digitalAssetInstrument({
      instrumentId: 'instrument:wbtc-wrapped',
      nativeAssetId: 'wrapped_btc',
      issuer: 'bridge',
      settlementAssets: ['SIMULATION_USD'],
    });
    const governance = evaluateListingGovernance(wrapped);
    assert.equal(governance.accepted, false);
  });

  it('rejects direct API bypass attempts', () => {
    const guard = guardExchangeApiBypass({
      route: '/api/v1/exchange/admin/listings',
      method: 'POST',
      declaredSymbol: 'ETH',
      bypassHeader: 'X-SUNREY-SKIP-LISTING-GOVERNANCE',
    });
    assert.equal(guard.allowed, false);
  });

  it('rejects unauthorized deposit-triggered native wallet credit', () => {
    const eth = guardNativeWalletCredit({
      ownerId: 'owner_1',
      assetId: 'ETH',
      source: 'EXTERNAL_DEPOSIT',
      scaledAmount: 1_000_000n,
    });
    assert.equal(eth.credited, false);
    const srSpoof = guardNativeWalletCredit({
      ownerId: 'owner_1',
      assetId: 'SR',
      source: 'EXTERNAL_DEPOSIT',
      scaledAmount: 1n,
    });
    assert.equal(srSpoof.credited, false);
    const bridge = guardNativeWalletCredit({
      ownerId: 'owner_1',
      assetId: 'SUNREY_COIN',
      source: 'BRIDGE',
      scaledAmount: 1n,
    });
    assert.equal(bridge.credited, false);
  });

  it('permits valid SR and MR native pairs in simulation', () => {
    const sunrey = digitalAssetInstrument({
      instrumentId: 'instrument:sunrey-coin-native',
      nativeAssetId: SUNREY_COIN_ASSET_ID,
      issuer: 'sunrey-chain',
      settlementAssets: [SUNREY_COIN_ASSET_ID, MOONREY_COIN_ASSET_ID],
    });
    const moonrey = digitalAssetInstrument({
      instrumentId: 'instrument:moonrey-coin-native',
      nativeAssetId: MOONREY_COIN_ASSET_ID,
      issuer: 'sunrey-chain',
      settlementAssets: [SUNREY_COIN_ASSET_ID, MOONREY_COIN_ASSET_ID],
    });
    assert.equal(evaluateClosedNativeListing(sunrey).allowed, true);
    assert.equal(evaluateClosedNativeListing(moonrey).allowed, true);
    assert.equal(nativePairAllowlisted(SUNREY_COIN_NATIVE_ASSET_ID, MOONREY_COIN_NATIVE_ASSET_ID), true);
    assert.equal(nativePairAllowlisted(SUNREY_COIN_ASSET_ID, MOONREY_COIN_ASSET_ID), true);
    assert.equal(nativePairAllowlisted('BTC', 'USD'), false);
    assert.equal(nativePairAllowlisted('SKYREY_COIN', 'SUNREY_COIN'), true);
    assert.equal(nativePairAllowlisted('SKYREY_COIN', 'SIMULATION_USD'), true);
  });

  it('permits authorized fiat settlement consideration without minting', () => {
    const prism = evaluatePrismProviderSettlement({
      issuerIdentity: 'circle',
      externalNetwork: 'ethereum-simulation',
      contractIdentifier: '0xsim_usdc',
      providerIdentity: 'prism-settlement-sim',
      transactionType: 'PAYMENT_CONFIRMATION',
      confirmationId: 'fiat_settle_1',
    });
    assert.equal(prism.ok, true);
    if (prism.ok) {
      assert.equal(prism.mintsNative, false);
    }
  });

  it('preserves non-monetary economic rights registry classes', () => {
    const rights = closedNativeClassificationCatalog().find((row) => row.classification === 'NON_MONETARY_ECONOMIC_RIGHT');
    assert.ok(rights);
    assert.equal(rights!.preservesNonMonetaryRights, true);
    assert.equal(rights!.authorizesNativeCryptoListing, false);
  });

  it('blocks permissionless bridge assets on interop', () => {
    assert.throws(() => refuseWrappedExternalCrypto('WBTC'), (err) => {
      return err instanceof InteropFailure && err.code === 'PROHIBITED_EXTERNAL_CRYPTO_FORBIDDEN';
    });
  });
});