//! SkyRey Wave 1 — registry profiles and operator surfaces.

use sunrey_native_assets::{
    apply_emit_epoch, apply_native_asset, distribution_merkle_root,
    emit_epoch::{skyrey_network_allows_emission, EmitEpochPayload, EMIT_EPOCH_TX_VERSION},
    issuance::IssuanceAuthorization,
    registry::{AssetStatus, NativeAssetId, NativeAssetRegistry},
    transaction::{NativeAssetOp, NativeAssetPayload},
    ApplyContext, AssetCrypto, AssetError, CryptoPolicy, DistributionEntry, NativeAssetLedger,
    SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION,
};
use sunrey_protocol::{LOCAL_DEV_CHAIN_ID, LOCAL_DEV_NETWORK_ID};

struct TestCrypto;

impl AssetCrypto for TestCrypto {
    fn suite_id(&self) -> &str {
        "TEST_SUITE"
    }
    fn algorithm_id(&self) -> &str {
        "TEST_ALG"
    }
    fn verify(
        &self,
        public_key: &[u8],
        message: &[u8],
        signature: &[u8],
    ) -> Result<(), AssetError> {
        if public_key == signature && !message.is_empty() {
            Ok(())
        } else {
            Err(AssetError::InvalidSignature)
        }
    }
}

fn apply_ctx<'a>(
    height: u64,
    crypto: &'a TestCrypto,
    policy: &'a CryptoPolicy,
) -> ApplyContext<'a> {
    ApplyContext {
        height,
        network_id: LOCAL_DEV_NETWORK_ID,
        chain_id: LOCAL_DEV_CHAIN_ID,
        environment: "simulation",
        production_network_enabled: false,
        protocol_version: 1,
        crypto,
        crypto_policy: policy,
        authorization: None,
    }
}

fn sample_emit(epoch: u64, total: u128, entries: Vec<DistributionEntry>) -> EmitEpochPayload {
    let root = distribution_merkle_root(&entries).unwrap();
    EmitEpochPayload {
        version: EMIT_EPOCH_TX_VERSION,
        asset_id: NativeAssetId::SkyReyCoin,
        epoch,
        settlement_root_digest: None,
        voucher_issuance_manifest_digest: None,
        emission_record_digest: [0xab; 32],
        total_quantity: total,
        distribution_root: root,
        distribution: entries,
        contributions: Vec::new(),
        parameter_set_version: SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION.to_string(),
    }
}

#[test]
fn registry_with_skyrey_lists_three_active_assets() {
    let registry = NativeAssetRegistry::with_skyrey();
    assert_eq!(registry.assets.len(), 3);
    for id in registry.registered_asset_ids() {
        let def = registry.get(id).unwrap();
        assert_eq!(def.status, AssetStatus::Active);
    }
}

#[test]
fn skyrey_transfer_succeeds_after_emit_epoch() {
    let mut ledger = NativeAssetLedger::with_skyrey();
    let crypto = TestCrypto;
    let policy = CryptoPolicy::development_classical("TEST_SUITE", "TEST_ALG");
    let payload = sample_emit(
        1,
        600,
        vec![
            DistributionEntry { recipient: "alice".into(), quantity: 500 },
            DistributionEntry { recipient: "bob".into(), quantity: 100 },
        ],
    );
    apply_emit_epoch(&mut ledger, &payload, &apply_ctx(1, &crypto, &policy)).unwrap();
    assert_eq!(ledger.available("alice", NativeAssetId::SkyReyCoin), 500);
    let xfer = NativeAssetPayload::transfer(
        "alice",
        "carol",
        sunrey_native_assets::AssetQuantity::new(NativeAssetId::SkyReyCoin, 40).unwrap(),
    );
    apply_native_asset(&mut ledger, &xfer, &apply_ctx(2, &crypto, &policy)).unwrap();
    assert_eq!(ledger.available("carol", NativeAssetId::SkyReyCoin), 40);
}

#[test]
fn emit_epoch_refused_on_mainnet_network_id() {
    assert!(!skyrey_network_allows_emission("net_sunrey_mainnet", false));
    assert!(skyrey_network_allows_emission("net_sunrey_testnet_1", false));
}

#[test]
fn generic_issue_refused_for_skyrey() {
    let mut ledger = NativeAssetLedger::with_skyrey();
    let crypto = TestCrypto;
    let policy = CryptoPolicy::development_classical("TEST_SUITE", "TEST_ALG");
    let payload = NativeAssetPayload {
        version: 1,
        op: NativeAssetOp::Issue,
        actor_id: "dev.faucet".into(),
        asset_id: NativeAssetId::SkyReyCoin,
        quantity: 10,
        counterparty: "alice".into(),
        lock_id: String::new(),
        lock_purpose: None,
        expiration_height: None,
        authorized_releaser: String::new(),
        authorization_id: "bad".into(),
        issuance_policy: "sunrey.issuance.development_faucet.v1".into(),
        proof_reference: String::new(),
        economic_unit_label: String::new(),
    };
    let auth = IssuanceAuthorization {
        authorization_id: "bad".into(),
        asset_id: NativeAssetId::SkyReyCoin,
        recipient: "alice".into(),
        quantity: 10,
        issuance_policy: "sunrey.issuance.development_faucet.v1".into(),
        proof_reference: String::new(),
        governance_policy_reference: "gov".into(),
        expiration_height: 10_000,
        issuer: "dev.faucet.authority".into(),
        suite_id: "TEST_SUITE".into(),
        algorithm_id: "TEST_ALG".into(),
        public_key: vec![0x11; 32],
        signature: vec![0x11; 32],
        network_id: "net_sunrey_local_dev".into(),
        chain_id: "chn_sunrey_local_dev".into(),
    };
    let ctx = ApplyContext {
        height: 1,
        network_id: "net_sunrey_local_dev",
        chain_id: "chn_sunrey_local_dev",
        environment: "simulation",
        production_network_enabled: false,
        protocol_version: 1,
        crypto: &crypto,
        crypto_policy: &policy,
        authorization: Some(&auth),
    };
    assert_eq!(
        apply_native_asset(&mut ledger, &payload, &ctx).unwrap_err(),
        AssetError::UnauthorizedIssuance
    );
}
