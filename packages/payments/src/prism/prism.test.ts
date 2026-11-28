import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { evaluatePrismProviderSettlement, prismSettlementBoundary } from './boundary.ts';

describe('PRISM external settlement boundary', () => {
  it('never issues native stablecoins or enables native crypto trading', () => {
    const boundary = prismSettlementBoundary();
    assert.equal(boundary.nativeStablecoinIssuance, false);
    assert.equal(boundary.nativeCryptoTrading, false);
    assert.equal(boundary.altersNativeSupply, false);
  });

  it('accepts active simulation provider settlement without minting', () => {
    const result = evaluatePrismProviderSettlement({
      issuerIdentity: 'circle',
      externalNetwork: 'ethereum-simulation',
      contractIdentifier: '0xsim_usdc',
      providerIdentity: 'prism-settlement-sim',
      transactionType: 'STABLECOIN_INBOUND_PROVIDER',
      confirmationId: 'pay_conf_1',
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.mintsNative, false);
    }
  });

  it('rejects revoked provider configuration', () => {
    const result = evaluatePrismProviderSettlement({
      issuerIdentity: 'revoked-issuer',
      externalNetwork: 'ethereum-simulation',
      contractIdentifier: '0xrevoked',
      providerIdentity: 'prism-settlement-revoked',
      transactionType: 'STABLECOIN_INBOUND_PROVIDER',
      confirmationId: 'pay_conf_2',
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.code, 'PROVIDER_DISABLED');
    }
  });
});