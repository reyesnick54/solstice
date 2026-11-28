import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { describe, it } from 'node:test';

import { guardNativeWalletCredit } from '../packages/custody/src/closed-native-economy.ts';
import { guardExchangeApiBypass } from '../packages/sunrey-exchange/src/closed-native-economy/api-guard.ts';
import { validateClosedNativeTradingPair } from '../packages/sunrey-exchange/src/closed-native-economy/order-guard.ts';
import { evaluateClosedNativeListing, nativePairAllowlisted } from '../packages/sunrey-exchange/src/closed-native-economy/listing.ts';
import { digitalAssetInstrument, evaluateListingGovernance } from '../packages/sunrey-exchange/src/instruments.ts';
import {
  evaluateAssetAdmissionFirewall,
  evaluateExternalFundingAdmission,
  prismSovereignAssetFirewallPolicy,
} from '../packages/payments/src/prism/index.ts';
import {
  MOONREY_COIN_ASSET_ID,
  SUNREY_COIN_NATIVE_ASSET_ID,
} from '../packages/sunrey-exchange/src/ids.ts';
import { SUNREY_COIN_ASSET_ID } from '../packages/sunrey-coin/src/ids.ts';

const NOW = '2026-11-28T12:00:00.000Z';

describe('SFF3-019 PRISM sovereign asset firewall', () => {
  it('documents firewall owner under payments PRISM without competing packages', () => {
    assert.equal(existsSync('docs/economics/sff3-019-prism-sovereign-asset-firewall.md'), true);
    assert.equal(existsSync('docs/architecture/chunks/sff3-019-prism-sovereign-asset-firewall.json'), true);
    assert.equal(existsSync('packages/prism'), false);
    assert.equal(existsSync('packages/payments/src/prism/firewall.ts'), true);
  });

  it('rejects adversarial listings and API bypass', () => {
    for (const symbol of ['BTC', 'ETH', 'SOL'] as const) {
      const decision = evaluateAssetAdmissionFirewall({
        nowUtc: NOW,
        subsystem: 'EXCHANGE_LISTING',
        action: 'LIST_EXTERNAL_CRYPTO',
        identity: { declaredSymbol: symbol, marketFamily: 'DIGITAL_ASSET' },
      });
      assert.equal(decision.authorizationStatus, 'DENIED');
      assert.ok(decision.evidenceRef.length > 10);
    }
    const api = guardExchangeApiBypass({
      route: '/api/v1/exchange/admin/listings',
      method: 'POST',
      declaredSymbol: 'ETH',
      bypassHeader: 'X-SUNREY-SKIP-LISTING-GOVERNANCE',
    });
    assert.equal(api.allowed, false);
  });

  it('rejects fake SR/MR tokens and unauthorized stablecoin listing', () => {
    const fakeSr = digitalAssetInstrument({
      instrumentId: 'instrument:0xdead_beef_sunrey_spoof',
      nativeAssetId: 'SR',
      issuer: 'external',
      settlementAssets: ['SIMULATION_USD'],
    });
    assert.equal(evaluateClosedNativeListing(fakeSr).allowed, false);
    const stableListing = evaluateAssetAdmissionFirewall({
      nowUtc: NOW,
      subsystem: 'EXCHANGE_LISTING',
      action: 'LIST_EXTERNAL_CRYPTO',
      identity: { declaredSymbol: 'USDT', marketFamily: 'DIGITAL_ASSET' },
    });
    assert.equal(stableListing.authorizationStatus, 'DENIED');
  });

  it('blocks custody admission bypass and deposit-triggered minting', () => {
    const eth = guardNativeWalletCredit({
      ownerId: 'owner_1',
      assetId: 'ETH',
      source: 'EXTERNAL_DEPOSIT',
      scaledAmount: 1000n,
    });
    assert.equal(eth.credited, false);
    const funding = evaluateExternalFundingAdmission({
      nowUtc: NOW,
      issuerIdentity: 'circle',
      externalNetwork: 'ethereum-simulation',
      contractIdentifier: '0xsim_usdc',
      providerIdentity: 'prism-settlement-sim',
      providerAuthenticated: true,
      complianceVerified: true,
      externalFinalityConfirmed: true,
      fiatConversionOrSettlementObligationConfirmed: true,
      confirmationId: 'conf_ok',
      evidenceExpiresAtUtc: '2026-11-28T13:00:00.000Z',
      nativeAssetId: 'SUNREY_COIN',
    });
    assert.equal(funding.mintsNative, false);
    assert.equal(funding.eligibleFiatFunding, true);
  });

  it('permits SR/MR fiat and native pairs while preserving securities families', () => {
    const sunrey = digitalAssetInstrument({
      instrumentId: 'instrument:sunrey-coin-native',
      nativeAssetId: SUNREY_COIN_ASSET_ID,
      issuer: 'sunrey-chain',
      settlementAssets: ['SIMULATION_USD'],
    });
    assert.equal(evaluateListingGovernance(sunrey).accepted, true);
    assert.equal(nativePairAllowlisted(SUNREY_COIN_NATIVE_ASSET_ID, 'SIMULATION_USD'), true);
    const order = validateClosedNativeTradingPair({
      nowUtc: NOW,
      baseAssetId: SUNREY_COIN_NATIVE_ASSET_ID,
      quoteAssetId: 'SIMULATION_USD',
    });
    assert.equal(order.ok, true);
    const equity = evaluateAssetAdmissionFirewall({
      nowUtc: NOW,
      subsystem: 'EXCHANGE_LISTING',
      action: 'NATIVE_LIST',
      identity: { marketFamily: 'EQUITY', declaredSymbol: 'AAPL_REF' },
    });
    assert.equal(equity.authorizationStatus, 'AUTHORIZED');
    assert.equal(prismSovereignAssetFirewallPolicy().liveRails, false);
  });
});