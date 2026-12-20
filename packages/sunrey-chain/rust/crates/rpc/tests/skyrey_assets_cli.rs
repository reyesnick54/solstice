//! SkyRey Wave 1 — registry profiles and operator surfaces.

use sunrey_native_assets::{
    apply_native_asset,
    emit_epoch::require_emit_epoch_environment,
    emit_epoch::{apply_emit_epoch, emit_epoch_payload, EmitEpochDistribution},
    issuance::{IssuanceAuthorization, SKYREY_EMIT_EPOCH_POLICY, SKYREY_EPOCH_ISSUER},
    registry::{AssetStatus, NativeAssetId, NativeAssetNetworkProfile, NativeAssetRegistry},
    transaction::{NativeAssetOp, NativeAssetPayload},
    ApplyContext, AssetCrypto, AssetError, CryptoPolicy, NativeAssetLedger,
    NativeAssetRegistry as _,
};
use sunrey_protocol::{TESTNET_1_CHAIN_ID, TESTNET_1_NETWORK_ID};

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

#[test]
fn testnet_registry_lists_three_active_assets() {
    let registry = NativeAssetRegistry::for_profile(NativeAssetNetworkProfile::Testnet);
    assert_eq!(registry.assets.len(), 3);
    for id in registry.registered_ids() {
        let def = registry.get(id).unwrap();
        assert_eq!(def.status, AssetStatus::Active);
    }
}

#[test]
fn mainnet_registry_has_two_active_and_skyrey_disabled() {
    let registry = NativeAssetRegistry::for_profile(NativeAssetNetworkProfile::Mainnet);
    assert_eq!(registry.get(NativeAssetId::SunReyCoin).unwrap().status, AssetStatus::Active);
    assert_eq!(registry.get(NativeAssetId::MoonReyCoin).unwrap().status, AssetStatus::Active);
    assert_eq!(registry.get(NativeAssetId::SkyReyCoin).unwrap().status, AssetStatus::Disabled);
}

#[test]
fn skyrey_transfer_succeeds_on_testnet_ledger() {
    let mut ledger = NativeAssetLedger::from_registry(NativeAssetRegistry::for_profile(
        NativeAssetNetworkProfile::Testnet,
    ));
    let crypto = TestCrypto;
    let policy = CryptoPolicy::development_classical("TEST_SUITE", "TEST_ALG");
    let distribution = EmitEpochDistribution {
        epoch_id: "epoch-cli-1".into(),
        allocations: vec![
            sunrey_native_assets::EpochAllocation {
                recipient: "alice".into(),
                quantity: "500".into(),
            },
            sunrey_native_assets::EpochAllocation {
                recipient: "bob".into(),
                quantity: "100".into(),
            },
        ],
    };
    let json = serde_json::to_string(&distribution).unwrap();
    let payload = emit_epoch_payload(&json, "auth-cli-1").unwrap();
    let auth = IssuanceAuthorization {
        authorization_id: "auth-cli-1".into(),
        asset_id: NativeAssetId::SkyReyCoin,
        recipient: String::new(),
        quantity: 600,
        issuance_policy: SKYREY_EMIT_EPOCH_POLICY.to_string(),
        proof_reference: distribution.epoch_id.clone(),
        governance_policy_reference: "gov.native.skyrey_coin.v1".into(),
        expiration_height: 10_000,
        issuer: SKYREY_EPOCH_ISSUER.to_string(),
        suite_id: "TEST_SUITE".into(),
        algorithm_id: "TEST_ALG".into(),
        public_key: vec![0x11; 32],
        signature: vec![0x11; 32],
        network_id: TESTNET_1_NETWORK_ID.to_string(),
        chain_id: TESTNET_1_CHAIN_ID.to_string(),
    };
    apply_emit_epoch(
        &mut ledger,
        &payload,
        &distribution,
        &auth,
        &crypto,
        &policy,
        1,
        TESTNET_1_NETWORK_ID,
        TESTNET_1_CHAIN_ID,
        false,
    )
    .unwrap();
    assert_eq!(ledger.available("alice", NativeAssetId::SkyReyCoin), 500);
    let xfer = NativeAssetPayload::transfer(
        "alice",
        "carol",
        sunrey_native_assets::AssetQuantity::new(NativeAssetId::SkyReyCoin, 40).unwrap(),
    );
    let ctx = ApplyContext {
        height: 2,
        network_id: TESTNET_1_NETWORK_ID,
        chain_id: TESTNET_1_CHAIN_ID,
        environment: "simulation",
        production_network_enabled: false,
        protocol_version: 1,
        crypto: &crypto,
        crypto_policy: &policy,
        authorization: None,
    };
    apply_native_asset(&mut ledger, &xfer, &ctx).unwrap();
    assert_eq!(ledger.available("carol", NativeAssetId::SkyReyCoin), 40);
}

#[test]
fn emit_epoch_refused_on_mainnet_network_id() {
    assert!(require_emit_epoch_environment("net_sunrey_mainnet", false).is_err());
    assert!(require_emit_epoch_environment("net_sunrey_testnet_1", false).is_ok());
}

#[test]
fn generic_issue_refused_for_skyrey() {
    let mut ledger = NativeAssetLedger::development();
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
