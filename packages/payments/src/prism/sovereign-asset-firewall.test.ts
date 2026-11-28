import assert from 'node:assert/strict';
import { describe, it, beforeEach } from 'node:test';

import { evaluateAssetAdmissionFirewall, prismSovereignAssetFirewallPolicy, resetFirewallMonitoringForTests } from './index.ts';
import { countFirewallBypassSignals } from './monitoring.ts';
import { evaluateExternalFundingAdmission } from './external-funding.ts';
import { handleProhibitedAssetIncident } from './incidents.ts';

const NOW = '2026-11-28T12:00:00.000Z';

describe('PRISM sovereign asset firewall', () => {
  beforeEach(() => {
    resetFirewallMonitoringForTests();
  });

  it('exposes simulation-only policy posture', () => {
    const policy = prismSovereignAssetFirewallPolicy();
    assert.equal(policy.liveRails, false);
    assert.deepEqual([...policy.nativeListingsOnly], ['SUNREY_COIN', 'MOONREY_COIN']);
  });

  it('rejects BTC ETH SOL listing attempts', () => {
    for (const symbol of ['BTC', 'ETH', 'SOL'] as const) {
      const decision = evaluateAssetAdmissionFirewall({
        nowUtc: NOW,
        subsystem: 'EXCHANGE_LISTING',
        action: 'LIST_EXTERNAL_CRYPTO',
        identity: { declaredSymbol: symbol, marketFamily: 'DIGITAL_ASSET' },
      });
      assert.equal(decision.authorizationStatus, 'DENIED');
      assert.ok(decision.reasonCodes.includes('PROHIBITED_EXTERNAL_CRYPTOCURRENCY'));
    }
    assert.ok(countFirewallBypassSignals() >= 3);
  });

  it('rejects stablecoin listing and ticker impersonation', () => {
    const stable = evaluateAssetAdmissionFirewall({
      nowUtc: NOW,
      subsystem: 'EXCHANGE_LISTING',
      action: 'LIST_EXTERNAL_CRYPTO',
      identity: { declaredSymbol: 'USDC', marketFamily: 'DIGITAL_ASSET' },
    });
    assert.equal(stable.authorizationStatus, 'DENIED');
    const spoof = evaluateAssetAdmissionFirewall({
      nowUtc: NOW,
      subsystem: 'EXCHANGE_LISTING',
      action: 'NATIVE_LIST',
      identity: {
        declaredSymbol: 'SR',
        issuerId: 'spoof',
        externalNetwork: 'ethereum',
        contractIdentifier: '0xdeadbeef',
        instrumentId: 'instrument:spoof',
        marketFamily: 'DIGITAL_ASSET',
      },
    });
    assert.ok(spoof.authorizationStatus === 'DENIED' || spoof.authorizationStatus === 'ESCALATE_OPERATIONS');
    assert.ok(
      spoof.reasonCodes.includes('TICKER_IMPERSONATION') || spoof.reasonCodes.includes('CONTRACT_SPOOF'),
    );
  });

  it('rejects wrapped assets, bridges, and legacy bypass', () => {
    const wrapped = evaluateAssetAdmissionFirewall({
      nowUtc: NOW,
      subsystem: 'CUSTODY_ADMISSION',
      action: 'WRAP_OR_BRIDGE',
      wrapped: true,
      identity: { declaredSymbol: 'WBTC', marketFamily: 'DIGITAL_ASSET' },
    });
    assert.equal(wrapped.authorizationStatus, 'DENIED');
    const legacy = evaluateAssetAdmissionFirewall({
      nowUtc: NOW,
      subsystem: 'API_ADMISSION',
      action: 'LEGACY_CONFIG_BYPASS',
      legacyBypassHeader: 'X-SUNREY-SKIP-LISTING-GOVERNANCE',
    });
    assert.equal(legacy.authorizationStatus, 'DENIED');
  });

  it('authorizes PRISM settlement instruments without minting', () => {
    const decision = evaluateAssetAdmissionFirewall({
      nowUtc: NOW,
      subsystem: 'SETTLEMENT_INSTRUMENT',
      action: 'SELECT_SETTLEMENT_INSTRUMENT',
      providerReference: 'prism-settlement-sim',
      settlementConfirmationId: 'settle_1',
      identity: {
        issuerId: 'circle',
        externalNetwork: 'ethereum-simulation',
        contractIdentifier: '0xsim_usdc',
        providerReference: 'prism-settlement-sim',
      },
    });
    assert.equal(decision.authorizationStatus, 'AUTHORIZED');
    assert.equal(decision.mintsNative, false);
    assert.equal(decision.assetClassification, 'EXTERNAL_SETTLEMENT_INSTRUMENT');
  });

  it('rejects revoked provider authorization and stale funding evidence', () => {
    const revoked = evaluateAssetAdmissionFirewall({
      nowUtc: NOW,
      subsystem: 'PAYMENT_PROVIDER',
      action: 'SELECT_SETTLEMENT_INSTRUMENT',
      providerReference: 'prism-settlement-revoked',
      identity: {
        issuerId: 'revoked-issuer',
        externalNetwork: 'ethereum-simulation',
        contractIdentifier: '0xrevoked',
        providerReference: 'prism-settlement-revoked',
      },
    });
    assert.equal(revoked.authorizationStatus, 'DENIED');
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
      confirmationId: 'fund_1',
      evidenceExpiresAtUtc: '2026-11-28T11:00:00.000Z',
      staleEvidence: true,
      nativeAssetId: 'SUNREY_COIN',
    });
    assert.equal(funding.eligibleFiatFunding, false);
    assert.equal(funding.code, 'STALE_EVIDENCE');
  });

  it('isolates prohibited asset incidents without native credit', () => {
    const incident = handleProhibitedAssetIncident({
      customerId: 'cust_99',
      declaredSymbol: 'ETH',
      declaredNetwork: 'ethereum',
      nowUtc: NOW,
    });
    assert.equal(incident.creditedNative, false);
    assert.equal(incident.autoConverted, false);
    assert.equal(incident.quarantineRecord.status, 'QUARANTINED');
  });
});