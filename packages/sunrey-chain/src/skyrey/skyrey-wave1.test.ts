import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { nativeAssetConstitution } from '../economics/constitution.ts';
import { nativeAssetRegistry } from '../native-assets/registry.ts';
import { nativeAssetIdFromProto, skyreyGenericIssuePermitted } from '../protocol/assets.ts';
import { WalletEngine } from '../wallet/engine.ts';
import {
  emitEpochRpcMetadata,
  parseEmitEpochDistributionWire,
  rpcNativeAssetCatalog,
  SKYREY_EMIT_EPOCH_POLICY,
  SKYREY_FAUCET_PERMITTED,
} from './index.ts';
import { formatWalletHoldings } from './wallet.ts';

describe('SkyRey Wave 1 — native asset registry, EMIT_EPOCH, wallet, RPC projection', () => {
  it('registers SKYREY_COIN in constitution and product registry', () => {
    const constitution = nativeAssetConstitution();
    const skyrey = constitution.assets.find((row) => row.assetId === 'SKYREY_COIN');
    assert.ok(skyrey);
    assert.equal(skyrey.displayName, 'SkyRey Coin');
    assert.equal(skyrey.feeEligibility, 'POLICY_DISABLED');
    assert.deepEqual(skyrey.permittedIssuanceClasses, ['EMIT_EPOCH']);
    const catalog = rpcNativeAssetCatalog();
    assert.equal(catalog.length, 3);
    assert.equal(nativeAssetIdFromProto(3), 'SKYREY_COIN');
    assert.equal(skyreyGenericIssuePermitted(), false);
    assert.equal(SKYREY_FAUCET_PERMITTED, false);
    const products = nativeAssetRegistry();
    assert.equal(products[2]?.issuancePolicyReference, 'sunrey.issuance.skyrey_coin.constitution.v1');
  });

  it('parses integer-only emit epoch distributions', () => {
    const parsed = parseEmitEpochDistributionWire({
      epoch_id: 'epoch-1',
      allocations: [
        { recipient: 'verifier_a', quantity: '30' },
        { recipient: 'verifier_b', quantity: '20' },
      ],
    });
    assert.ok(!('code' in parsed));
    if ('code' in parsed) {
      assert.fail('expected valid emit epoch distribution');
    }
    const meta = emitEpochRpcMetadata(parsed);
    assert.equal(meta.totalQuantity, '50');
    assert.equal(meta.epochId, 'epoch-1');
    assert.equal(meta.issuancePolicy, SKYREY_EMIT_EPOCH_POLICY);
    const emptyEpoch = parseEmitEpochDistributionWire({ epoch_id: '', allocations: [] });
    assert.ok('code' in emptyEpoch);
    assert.equal(emptyEpoch.code, 'SCHEMA_INVALID');
    const fractional = parseEmitEpochDistributionWire({
      epoch_id: 'x',
      allocations: [{ recipient: 'a', quantity: '1.5' }],
    });
    assert.ok('code' in fractional);
    assert.equal(fractional.code, 'SCHEMA_INVALID');
  });

  it('wallet balance projection includes SKYREY_COIN separately from fee assets', () => {
    const wallet = new WalletEngine();
    wallet.unlock('development-passphrase');
    const created = wallet.createWallet({
      walletId: 'alice',
      ownerActorId: 'actor.alice',
      walletType: 'HUMAN',
      signerLabels: ['alice.primary'],
    });
    assert.equal('ok' in created, false);
    wallet.faucet('bca.alice', 100n, 'SUNREY_COIN');
    wallet.creditSkyrey('bca.alice', 42n);
    const sun = wallet.holdings('bca.alice', 'SUNREY_COIN');
    const moon = wallet.holdings('bca.alice', 'MOONREY_COIN');
    const formatted = formatWalletHoldings({
      accountId: 'bca.alice',
      sunrey: sun,
      moonrey: moon,
      skyrey: { available: wallet.skyreyBalance('bca.alice') },
    });
    assert.equal(formatted.SKYREY_COIN.available, '42');
  });
});