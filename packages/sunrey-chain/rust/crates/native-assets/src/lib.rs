//! Dual native asset protocol for SunRey Coin and MoonRey Coin.
//!
//! Protocol-native assets. Not ERC-20, not Ethereum contracts, not a
//! second application ledger. Development chain state is
//! `NATIVE_BLOCKCHAIN_AUTHORITY` and does not import application supply.

pub mod apply;
pub mod authority;
pub mod civic_evidence_anchor;
pub mod civic_settlement;
pub mod crypto_policy;
pub mod distribution;
pub mod emission;
pub mod emit_epoch;
pub mod error;
pub mod exchange;
pub mod faucet;
pub mod issuance;
pub mod migration;
pub mod monetary;
pub mod policy;
pub mod quantity;
pub mod redeem_voucher;
pub mod registry;
pub mod settlement;
pub mod skyrey_authorities;
pub mod skyrey_burn;
pub mod skyrey_emission_schedule;
pub mod skyrey_settlement;
pub mod skyrey_supply_report;
pub mod state;
pub mod transaction;
pub mod voucher_pool;
pub mod voucher_signature;
pub use voucher_pool::SkyReyEpochVoucherPool;
pub mod wise;

pub use apply::{
    apply_emit_epoch, apply_native_asset, apply_skyrey_settlement_anchor, ApplyContext,
};
pub use authority::{AssetAuthority, AuthorityBoundary};
pub use civic_evidence_anchor::{
    civic_evidence_batch_requires_registered_authority, verify_civic_evidence_anchor_authorization,
    SKYREY_CIVIC_EVIDENCE_ANCHOR_ISSUER_TESTNET, SKYREY_CIVIC_EVIDENCE_ANCHOR_POLICY,
    SKYREY_CIVIC_EVIDENCE_ANCHOR_SCHEMA,
};
pub use civic_settlement::{
    apply_civic_settlement_reversal, verify_civic_settlement_reversal_authorization,
    CivicSettlementApplyContext, CivicSettlementReversalPayload, CIVIC_SETTLEMENT_REVERSAL_OP,
    CIVIC_SETTLEMENT_REVERSAL_TAG, CIVIC_SETTLEMENT_REVERSAL_TAG_V2,
    CIVIC_SETTLEMENT_REVERSAL_TX_VERSION, CIVIC_SETTLEMENT_REVERSAL_TX_VERSION_V2,
    SKYREY_CIVIC_SETTLEMENT_ISSUER, SKYREY_CIVIC_SETTLEMENT_ISSUER_TESTNET,
};
pub use crypto_policy::{AssetCrypto, CryptoClass, CryptoPolicy};
pub use distribution::{distribution_leaf_hash, distribution_merkle_root, DistributionEntry};
pub use emission::{
    compute_emission_computation, compute_emission_minor, field_name_violates_i1,
    AssertEmitEpochV2Payload, CivicSettlementRootPayload, EmissionComputation, EmissionShare,
    EmitEpochV2Payload, SettledClaimWork, SettledVerifierWork, SettledWork,
    CIVIC_SETTLEMENT_ROOT_DOMAIN, CIVIC_SETTLEMENT_ROOT_PAYLOAD_TAG, EMIT_EPOCH_PAYLOAD_TAG_V2,
    EMIT_EPOCH_TX_VERSION_V2,
};
pub use emit_epoch::{
    is_skyrey_development_parameter_set, is_testnet_wise_parameter_set,
    mainnet_rejects_emit_epoch_v3, skyrey_challenge_window_blocks,
    skyrey_challenge_window_for_parameter_set, skyrey_network_allows_development_parameter_sets,
    skyrey_network_allows_emission, skyrey_network_allows_v1_arbitrary_emit, wise_parameter_set,
    EmitEpochPayload, EMIT_EPOCH_PAYLOAD_TAG, EMIT_EPOCH_PAYLOAD_TAG_V3, EMIT_EPOCH_TX_VERSION,
    EMIT_EPOCH_TX_VERSION_V3, SKYREY_CHALLENGE_WINDOW_BLOCKS_TESTNET,
    SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION, SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION_V2,
    SKYREY_EPOCH_CAP_DEVELOPMENT, SKYREY_TESTNET_BLOCKS_PER_EPOCH_V3,
    SKYREY_TESTNET_EMISSION_DELAY_BLOCKS, SKYREY_TESTNET_EPOCH_CAP, SKYREY_TESTNET_MAX_EPOCHS_V3,
    SKYREY_TESTNET_PARAMETER_SET_VERSION, SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
    SKYREY_TESTNET_PHI_MINOR_PPM, SKYREY_TESTNET_V3_CHALLENGE_WINDOW_BLOCKS,
    SKYREY_TESTNET_V3_PARAMETER_SET_VERSION,
};
pub use error::AssetError;
pub use exchange::{
    NativeAssetSettlementAdapter, NativeAssetSettlementPort, SettlementDvp, SettlementHold,
    SettlementTransfer,
};
pub use faucet::{
    faucet_notice, faucet_payload, faucet_permitted, require_faucet_environment, FaucetRequest,
};
pub use issuance::{
    DevelopmentMoonReyIssuanceAuthority, DevelopmentSkyReyEmissionAuthority,
    DevelopmentSunReyIssuanceAuthority, EconomicAuthorizationArtifact, IssuanceAuthorization,
    IssuanceVerifyCtx, MoonReyIssuanceAuthorityPort, SkyReyEmissionAuthorityPort,
    SunReyNativeIssuanceAuthority, DEVELOPMENT_FAUCET_POLICY, DEV_FAUCET_ISSUER,
    MOONREY_ISSUANCE_POLICY, SKYREY_CIVIC_SETTLEMENT_REVERSAL_POLICY,
    SKYREY_EMIT_EPOCH_ISSUANCE_POLICY, SUNREY_ISSUANCE_POLICY,
};
pub use migration::AssetMigrationManifest;
pub use monetary::{
    MonetaryPolicyState, MonetarySupplyIdentity, MONETARY_POLICY_VERSION,
    PRODUCTION_PARAMETER_UNCONFIGURED,
};
pub use policy::{AssetPolicy, PolicyDecision, PolicyReason};
pub use quantity::AssetQuantity;
pub use redeem_voucher::{
    apply_redeem_voucher, blind_voucher_sentinel_root, mainnet_rejects_redeem_voucher,
    RedeemVoucherPayload, NATIVE_ASSET_REDEEM_VOUCHER_OP, REDEEM_VOUCHER_PAYLOAD_TAG,
    REDEEM_VOUCHER_TX_VERSION,
};
pub use registry::{
    NativeAssetDefinition, NativeAssetId, NativeAssetRegistry, TICKER_STATUS_NOT_ASSIGNED,
};
pub use settlement::{
    apply_exchange_settlement, apply_settlement_batch, BatchApplyResult, BatchMode,
    ExchangeSettlementAuthority, ExchangeSettlementPayload, SettlementApplyContext,
    SettlementBatch, SettlementLeg, SettlementLegKind, SettlementSource,
    EXCHANGE_SETTLEMENT_ISSUER, EXCHANGE_SETTLEMENT_POLICY, EXCHANGE_SETTLEMENT_TAG,
    MAX_BATCH_BYTES, MAX_BATCH_EXECUTION_UNITS, MAX_BATCH_LEGS, MAX_BATCH_TRADES,
    SETTLEMENT_TX_VERSION,
};
pub use skyrey_authorities::{
    authority_manifest_for_network, install_network_authorities,
    require_registered_civic_evidence_anchor_signer, require_registered_settlement_signer,
    AuthorityManifestEntry, CIVIC_EVIDENCE_ANCHOR_AUTHORITY_DEV_LABEL,
    SKYREY_SETTLEMENT_AUTHORITY_DEV_LABEL, SKYREY_SETTLEMENT_AUTHORITY_ISSUER,
    TESTNET_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_PUBLIC_KEY_HEX,
    TESTNET_SKYREY_SETTLEMENT_AUTHORITY_PUBLIC_KEY_HEX,
};
pub use skyrey_burn::{validate_skyrey_burn, SKYREY_PROTOCOL_SINK_ACCOUNT};
pub use skyrey_emission_schedule::{
    skyrey_testnet_cumulative_caps_through, skyrey_testnet_epoch_cap, skyrey_testnet_v3_epoch_cap,
    SKYREY_TESTNET_PARAMETER_SET_VERSION_V2, SKYREY_TESTNET_V3_CAP_FLOOR_MINOR,
    SKYREY_TESTNET_V3_CAP_INITIAL_MINOR, SKYREY_TESTNET_V3_DECAY_DEN, SKYREY_TESTNET_V3_DECAY_NUM,
    SKYREY_TESTNET_V3_DECAY_PERIOD_EPOCHS, SKYREY_TESTNET_V3_EMISSION_DELAY_BLOCKS,
    SKYREY_TESTNET_V3_EMIT_EPOCH_PAYLOAD_TAG, SKYREY_TESTNET_V3_EMIT_EPOCH_TX_VERSION,
    SKYREY_TESTNET_V3_FROZEN_CONTENT_SHA256, SKYREY_TESTNET_V3_PHI_MINOR_PPM,
    SKYREY_TESTNET_V3_SETTLEMENT_ANCHOR_TAG, SKYREY_TESTNET_V3_WISE_SPLIT_RULE_ID,
};
pub use skyrey_settlement::{
    PseudonymAddressMapping, SettlementContribution, SkyReyAnchoredSettlement,
    SkyReySettlementAnchorPayload,
};
pub use skyrey_supply_report::SkyReyEpochSupplyReport;
pub use state::ExchangeSettlementRecord;
pub use state::SkyReyBurnCategory;
pub use state::{
    AssetBurnRecord, AssetHolding, AssetIssuanceRecord, AssetLock, AssetSupplyState,
    AssetTransferRecord, LockPurpose, LockStatus, NativeAssetLedger, SkyReyEpochIssuanceRecord,
};
pub use transaction::{NativeAssetOp, NativeAssetPayload};
pub use voucher_signature::{
    parse_prepared_voucher, verify_rfc9474_signature, verify_voucher_redemption,
    voucher_key_certificate_message, voucher_serial_digest, ParsedVoucherMessage,
    VoucherRedemptionProof, SKYREY_VOUCHER_SCHEMA, VOUCHER_KEY_CERTIFICATE_DOMAIN,
};
pub use wise::{
    validate_ascii_epoch_label, wise_emission_total, wise_split, wise_split_for_parameter_set,
    wise_split_legacy_v2, work_minor_to_w_q32, WiseContributionShare, WiseParameterSet,
    WISE_PHI_SCALE_PPM,
};

pub const LEDGER_STORE_KEY: &[u8] = b"native-ledger-v1";

#[cfg(test)]
mod tests {
    const TEST_SETTLEMENT_AUTHORITY_KEY: [u8; 32] = [0x11; 32];

    /// Registers the unit-test settlement authority key (the `TestCrypto`
    /// fixture key) and anchors as that authority.
    fn anchor_as_test_authority(
        ledger: &mut NativeAssetLedger,
        payload: &SkyReySettlementAnchorPayload,
        ctx: &ApplyContext<'_>,
    ) -> Result<(), AssetError> {
        ledger.register_skyrey_settlement_authority(
            crate::skyrey_authorities::SKYREY_SETTLEMENT_AUTHORITY_ISSUER,
            TEST_SETTLEMENT_AUTHORITY_KEY.to_vec(),
        )?;
        apply_skyrey_settlement_anchor(ledger, payload, ctx, &[&TEST_SETTLEMENT_AUTHORITY_KEY])
    }

    use super::*;
    use crate::authority::ECONOMIC_UNIT_LABEL_DEVELOPMENT;
    use crate::faucet::FAUCET_ACTOR;
    use crate::issuance::DEV_FAUCET_ISSUER;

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
            if public_key == signature && !message.is_empty() && public_key == [0x11; 32] {
                Ok(())
            } else {
                Err(AssetError::InvalidSignature)
            }
        }
    }

    fn policy() -> CryptoPolicy {
        CryptoPolicy::development_classical("TEST_SUITE", "TEST_ALG")
    }

    fn ctx<'a>(
        height: u64,
        crypto: &'a TestCrypto,
        policy: &'a CryptoPolicy,
        auth: Option<&'a IssuanceAuthorization>,
    ) -> ApplyContext<'a> {
        ApplyContext {
            height,
            network_id: "net_sunrey_local_dev",
            chain_id: "chn_sunrey_local_dev",
            environment: "simulation",
            production_network_enabled: false,
            protocol_version: 1,
            crypto,
            crypto_policy: policy,
            authorization: auth,
        }
    }

    fn signed_auth(
        id: &str,
        asset: NativeAssetId,
        recipient: &str,
        qty: u128,
        policy_id: &str,
    ) -> IssuanceAuthorization {
        let mut auth = IssuanceAuthorization {
            authorization_id: id.to_string(),
            asset_id: asset,
            recipient: recipient.to_string(),
            quantity: qty,
            issuance_policy: policy_id.to_string(),
            proof_reference: format!("faucet:{id}"),
            governance_policy_reference: "gov.native.dev.v1".to_string(),
            expiration_height: 10_000,
            issuer: DEV_FAUCET_ISSUER.to_string(),
            suite_id: "TEST_SUITE".to_string(),
            algorithm_id: "TEST_ALG".to_string(),
            public_key: vec![0x11; 32],
            signature: vec![0x11; 32],
            network_id: "net_sunrey_local_dev".to_string(),
            chain_id: "chn_sunrey_local_dev".to_string(),
        };
        auth.signature = auth.public_key.clone();
        auth
    }

    fn issue(
        ledger: &mut NativeAssetLedger,
        asset: NativeAssetId,
        recipient: &str,
        qty: u128,
        auth_id: &str,
        height: u64,
    ) {
        let crypto = TestCrypto;
        let policy = policy();
        let auth = signed_auth(auth_id, asset, recipient, qty, DEVELOPMENT_FAUCET_POLICY);
        let payload = NativeAssetPayload {
            version: 1,
            op: NativeAssetOp::Issue,
            actor_id: FAUCET_ACTOR.to_string(),
            asset_id: asset,
            quantity: qty,
            counterparty: recipient.to_string(),
            lock_id: String::new(),
            lock_purpose: None,
            expiration_height: None,
            authorized_releaser: String::new(),
            authorization_id: auth_id.to_string(),
            issuance_policy: DEVELOPMENT_FAUCET_POLICY.to_string(),
            proof_reference: format!("faucet:{auth_id}"),
            economic_unit_label: ECONOMIC_UNIT_LABEL_DEVELOPMENT.to_string(),
        };
        apply_native_asset(ledger, &payload, &ctx(height, &crypto, &policy, Some(&auth))).unwrap();
    }

    #[test]
    fn sunrey_and_moonrey_are_distinct_and_tickers_unassigned() {
        let registry = NativeAssetRegistry::development();
        let sun = registry.get(NativeAssetId::SunReyCoin).unwrap();
        let moon = registry.get(NativeAssetId::MoonReyCoin).unwrap();
        assert_ne!(sun.asset_id, moon.asset_id);
        assert_eq!(sun.ticker_status, TICKER_STATUS_NOT_ASSIGNED);
        assert_eq!(moon.ticker_status, TICKER_STATUS_NOT_ASSIGNED);
        assert_eq!(sun.display_name, "SunRey Coin");
        assert_eq!(moon.display_name, "MoonRey Coin");
        assert_eq!(sun.precision, 6);
        assert_eq!(moon.precision, 6);
    }

    #[test]
    fn cross_asset_arithmetic_rejected() {
        let a = AssetQuantity::new(NativeAssetId::SunReyCoin, 10).unwrap();
        let b = AssetQuantity::new(NativeAssetId::MoonReyCoin, 10).unwrap();
        assert_eq!(a.checked_add(b).unwrap_err(), AssetError::CrossAssetArithmetic);
        assert_eq!(a.checked_sub(b).unwrap_err(), AssetError::CrossAssetArithmetic);
    }

    #[test]
    fn overflow_rejected() {
        let a = AssetQuantity::new(NativeAssetId::SunReyCoin, AssetQuantity::MAX).unwrap();
        let one = AssetQuantity::new(NativeAssetId::SunReyCoin, 1).unwrap();
        assert_eq!(a.checked_add(one).unwrap_err(), AssetError::Overflow);
        assert_eq!(a.checked_mul(2).unwrap_err(), AssetError::Overflow);
        assert_eq!(one.checked_sub(a).unwrap_err(), AssetError::Overflow);
    }

    #[test]
    fn unauthorized_issuance_rejected() {
        let mut ledger = NativeAssetLedger::development();
        let crypto = TestCrypto;
        let policy = policy();
        let payload = NativeAssetPayload {
            version: 1,
            op: NativeAssetOp::Issue,
            actor_id: "alice".to_string(),
            asset_id: NativeAssetId::MoonReyCoin,
            quantity: 50,
            counterparty: "alice".to_string(),
            lock_id: String::new(),
            lock_purpose: None,
            expiration_height: None,
            authorized_releaser: String::new(),
            authorization_id: "nope".to_string(),
            issuance_policy: String::new(),
            proof_reference: String::new(),
            economic_unit_label: String::new(),
        };
        let err =
            apply_native_asset(&mut ledger, &payload, &ctx(1, &crypto, &policy, None)).unwrap_err();
        assert_eq!(err, AssetError::UnauthorizedIssuance);
    }

    #[test]
    fn issuance_replay_rejected() {
        let mut ledger = NativeAssetLedger::development();
        issue(&mut ledger, NativeAssetId::SunReyCoin, "alice", 100, "auth-1", 1);
        let crypto = TestCrypto;
        let policy = policy();
        let auth = signed_auth(
            "auth-1",
            NativeAssetId::SunReyCoin,
            "alice",
            100,
            DEVELOPMENT_FAUCET_POLICY,
        );
        let payload = NativeAssetPayload {
            version: 1,
            op: NativeAssetOp::Issue,
            actor_id: FAUCET_ACTOR.to_string(),
            asset_id: NativeAssetId::SunReyCoin,
            quantity: 100,
            counterparty: "alice".to_string(),
            lock_id: String::new(),
            lock_purpose: None,
            expiration_height: None,
            authorized_releaser: String::new(),
            authorization_id: "auth-1".to_string(),
            issuance_policy: DEVELOPMENT_FAUCET_POLICY.to_string(),
            proof_reference: "faucet:auth-1".to_string(),
            economic_unit_label: ECONOMIC_UNIT_LABEL_DEVELOPMENT.to_string(),
        };
        let err = apply_native_asset(&mut ledger, &payload, &ctx(2, &crypto, &policy, Some(&auth)))
            .unwrap_err();
        assert_eq!(err, AssetError::IssuanceReplay);
    }

    #[test]
    fn transfer_succeeds_and_overspend_rejected() {
        let mut ledger = NativeAssetLedger::development();
        issue(&mut ledger, NativeAssetId::SunReyCoin, "alice", 100, "a1", 1);
        let crypto = TestCrypto;
        let policy = policy();
        let ok = NativeAssetPayload::transfer(
            "alice",
            "bob",
            AssetQuantity::new(NativeAssetId::SunReyCoin, 40).unwrap(),
        );
        apply_native_asset(&mut ledger, &ok, &ctx(2, &crypto, &policy, None)).unwrap();
        assert_eq!(ledger.available("alice", NativeAssetId::SunReyCoin), 60);
        assert_eq!(ledger.available("bob", NativeAssetId::SunReyCoin), 40);
        let over = NativeAssetPayload::transfer(
            "alice",
            "bob",
            AssetQuantity::new(NativeAssetId::SunReyCoin, 61).unwrap(),
        );
        assert_eq!(
            apply_native_asset(&mut ledger, &over, &ctx(3, &crypto, &policy, None)).unwrap_err(),
            AssetError::InsufficientAsset
        );
    }

    #[test]
    fn locked_funds_unavailable_then_unlock_succeeds() {
        let mut ledger = NativeAssetLedger::development();
        issue(&mut ledger, NativeAssetId::MoonReyCoin, "alice", 80, "m1", 1);
        let crypto = TestCrypto;
        let policy = policy();
        let lock = NativeAssetPayload {
            version: 1,
            op: NativeAssetOp::Lock,
            actor_id: "alice".to_string(),
            asset_id: NativeAssetId::MoonReyCoin,
            quantity: 50,
            counterparty: String::new(),
            lock_id: "lock-1".to_string(),
            lock_purpose: Some(LockPurpose::Escrow),
            expiration_height: None,
            authorized_releaser: "alice".to_string(),
            authorization_id: String::new(),
            issuance_policy: String::new(),
            proof_reference: String::new(),
            economic_unit_label: String::new(),
        };
        apply_native_asset(&mut ledger, &lock, &ctx(2, &crypto, &policy, None)).unwrap();
        let spend_locked = NativeAssetPayload::transfer(
            "alice",
            "bob",
            AssetQuantity::new(NativeAssetId::MoonReyCoin, 40).unwrap(),
        );
        assert_eq!(
            apply_native_asset(&mut ledger, &spend_locked, &ctx(3, &crypto, &policy, None))
                .unwrap_err(),
            AssetError::AssetLocked
        );
        let unlock = NativeAssetPayload {
            version: 1,
            op: NativeAssetOp::Unlock,
            actor_id: "alice".to_string(),
            asset_id: NativeAssetId::MoonReyCoin,
            quantity: 50,
            counterparty: String::new(),
            lock_id: "lock-1".to_string(),
            lock_purpose: Some(LockPurpose::Escrow),
            expiration_height: None,
            authorized_releaser: "alice".to_string(),
            authorization_id: String::new(),
            issuance_policy: String::new(),
            proof_reference: String::new(),
            economic_unit_label: String::new(),
        };
        apply_native_asset(&mut ledger, &unlock, &ctx(4, &crypto, &policy, None)).unwrap();
        apply_native_asset(&mut ledger, &spend_locked, &ctx(5, &crypto, &policy, None)).unwrap();
        assert_eq!(ledger.available("bob", NativeAssetId::MoonReyCoin), 40);
    }

    #[test]
    fn skyrey_third_party_challenge_bond_escrow_cannot_spend() {
        let mut ledger = NativeAssetLedger::with_skyrey();
        ledger.credit_available("member.challenger", NativeAssetId::SkyReyCoin, 100_000).unwrap();
        let mut supply = ledger.supply(NativeAssetId::SkyReyCoin);
        supply.issued = supply.issued.checked_add(100_000).unwrap();
        supply.circulating = supply.circulating.checked_add(100_000).unwrap();
        ledger.supplies.insert(NativeAssetId::SkyReyCoin, supply);
        let crypto = TestCrypto;
        let policy = policy();
        let testnet_ctx = |h| ApplyContext {
            height: h,
            network_id: sunrey_protocol::TESTNET_1_NETWORK_ID,
            chain_id: sunrey_protocol::TESTNET_1_CHAIN_ID,
            environment: "simulation",
            production_network_enabled: false,
            protocol_version: 1,
            crypto: &crypto,
            crypto_policy: &policy,
            authorization: None,
        };
        let bond_minor = 50_000u128;
        let lock = NativeAssetPayload {
            version: 1,
            op: NativeAssetOp::Lock,
            actor_id: "member.challenger".to_string(),
            asset_id: NativeAssetId::SkyReyCoin,
            quantity: bond_minor,
            counterparty: String::new(),
            lock_id: "cip.challenge.bond.fixture.001".to_string(),
            lock_purpose: Some(LockPurpose::Escrow),
            expiration_height: None,
            authorized_releaser: String::new(),
            authorization_id: String::new(),
            issuance_policy: String::new(),
            proof_reference: String::new(),
            economic_unit_label: String::new(),
        };
        apply_native_asset(&mut ledger, &lock, &testnet_ctx(2)).unwrap();
        let lock_record = ledger.locks.get("cip.challenge.bond.fixture.001").unwrap();
        assert_eq!(lock_record.purpose, LockPurpose::Escrow);
        assert_eq!(lock_record.status, LockStatus::Locked);

        let spend_locked = NativeAssetPayload::transfer(
            "member.challenger",
            "someone.else",
            AssetQuantity::new(NativeAssetId::SkyReyCoin, 100_000).unwrap(),
        );
        assert_eq!(
            apply_native_asset(&mut ledger, &spend_locked, &testnet_ctx(3)).unwrap_err(),
            AssetError::AssetLocked
        );
        assert_eq!(
            ledger.locks.get("cip.challenge.bond.fixture.001").unwrap().quantity,
            bond_minor
        );
    }

    #[test]
    fn burn_changes_supply_and_reconciliation_is_exact() {
        let mut ledger = NativeAssetLedger::development();
        issue(&mut ledger, NativeAssetId::SunReyCoin, "alice", 100, "b1", 1);
        let crypto = TestCrypto;
        let policy = policy();
        let burn = NativeAssetPayload {
            version: 1,
            op: NativeAssetOp::Burn,
            actor_id: "alice".to_string(),
            asset_id: NativeAssetId::SunReyCoin,
            quantity: 25,
            counterparty: String::new(),
            lock_id: String::new(),
            lock_purpose: None,
            expiration_height: None,
            authorized_releaser: String::new(),
            authorization_id: String::new(),
            issuance_policy: String::new(),
            proof_reference: String::new(),
            economic_unit_label: String::new(),
        };
        apply_native_asset(&mut ledger, &burn, &ctx(2, &crypto, &policy, None)).unwrap();
        let supply = ledger.supply(NativeAssetId::SunReyCoin);
        assert_eq!(supply.issued, 100);
        assert_eq!(supply.burned, 25);
        assert_eq!(supply.circulating, 75);
        ledger.reconcile_all().unwrap();
    }

    #[test]
    fn wrong_chain_and_wrong_suite_rejected() {
        let crypto = TestCrypto;
        let policy = policy();
        let mut auth =
            signed_auth("x", NativeAssetId::SunReyCoin, "alice", 10, DEVELOPMENT_FAUCET_POLICY);
        auth.chain_id = "chn_other".to_string();
        let mut ledger = NativeAssetLedger::development();
        let payload = faucet_payload(&FaucetRequest {
            asset_id: NativeAssetId::SunReyCoin,
            recipient: "alice".to_string(),
            quantity: 10,
            authorization_id: "x".to_string(),
        })
        .unwrap();
        assert_eq!(
            apply_native_asset(&mut ledger, &payload, &ctx(1, &crypto, &policy, Some(&auth)))
                .unwrap_err(),
            AssetError::WrongChain
        );
        auth.chain_id = "chn_sunrey_local_dev".to_string();
        auth.suite_id = "OTHER_SUITE".to_string();
        assert_eq!(
            apply_native_asset(&mut ledger, &payload, &ctx(1, &crypto, &policy, Some(&auth)))
                .unwrap_err(),
            AssetError::InvalidCryptoSuite
        );
    }

    #[test]
    fn application_supply_not_imported_and_faucet_blocked_in_production() {
        let boundary = AuthorityBoundary::development();
        assert!(!boundary.application_supply_imported);
        assert!(!boundary.production_migration_performed);
        assert_eq!(boundary.native_chain, AssetAuthority::NativeBlockchainAuthority);
        let ledger = NativeAssetLedger::development();
        assert_eq!(ledger.supply(NativeAssetId::SunReyCoin).issued, 0);
        assert_eq!(
            require_faucet_environment("production", true, "net_sunrey_main").unwrap_err(),
            AssetError::FaucetForbidden
        );
        assert!(faucet_permitted("simulation", false, "net_sunrey_local_dev"));
        assert!(faucet_permitted("simulation", false, "net_sunrey_testnet_1"));
        assert!(!faucet_permitted("simulation", false, "net_sunrey_reserved_production"));
    }

    #[test]
    fn ledger_round_trip_and_identical_commitments() {
        let mut a = NativeAssetLedger::development();
        issue(&mut a, NativeAssetId::SunReyCoin, "alice", 70, "r1", 1);
        issue(&mut a, NativeAssetId::MoonReyCoin, "bob", 30, "r2", 2);
        let bytes = a.canonical_bytes();
        let b = NativeAssetLedger::decode(&bytes).unwrap();
        assert_eq!(a.canonical_bytes(), b.canonical_bytes());
        let manifest = AssetMigrationManifest::development_fixture();
        manifest.validate_schema().unwrap();
        assert!(!manifest.production_migration_performed);
    }

    fn signed_settlement_auth(settlement_id: &str, nonce: u64) -> ExchangeSettlementAuthority {
        let mut auth = ExchangeSettlementAuthority {
            settlement_id: settlement_id.to_string(),
            issuer: EXCHANGE_SETTLEMENT_ISSUER.to_string(),
            policy_version: EXCHANGE_SETTLEMENT_POLICY.to_string(),
            network_id: "net_sunrey_local_dev".to_string(),
            chain_id: "chn_sunrey_local_dev".to_string(),
            nonce,
            expiration_height: 10_000,
            suite_id: "TEST_SUITE".to_string(),
            algorithm_id: "TEST_ALG".to_string(),
            public_key: vec![0x11; 32],
            signature: vec![],
        };
        auth.signature = auth.public_key.clone();
        auth
    }

    struct DvpSpec {
        settlement_id: &'static str,
        trade_id: &'static str,
        seller_lock: &'static str,
        buyer_lock: &'static str,
        nonce: u64,
        trading_fee: u128,
        network_fee: u128,
    }

    fn dvp_payload(spec: DvpSpec) -> ExchangeSettlementPayload {
        let DvpSpec {
            settlement_id,
            trade_id,
            seller_lock,
            buyer_lock,
            nonce,
            trading_fee,
            network_fee,
        } = spec;
        let fee_to = "fees";
        let mut legs = vec![
            SettlementLeg {
                asset_id: NativeAssetId::SunReyCoin,
                from: "bob".to_string(),
                to: "alice".to_string(),
                quantity: 10,
                source: SettlementSource::Lock { lock_id: seller_lock.to_string() },
                kind: SettlementLegKind::Base,
            },
            SettlementLeg {
                asset_id: NativeAssetId::MoonReyCoin,
                from: "alice".to_string(),
                to: "bob".to_string(),
                quantity: 25,
                source: SettlementSource::Lock { lock_id: buyer_lock.to_string() },
                kind: SettlementLegKind::Quote,
            },
        ];
        if trading_fee > 0 {
            legs.push(SettlementLeg {
                asset_id: NativeAssetId::MoonReyCoin,
                from: "alice".to_string(),
                to: fee_to.to_string(),
                quantity: trading_fee,
                source: SettlementSource::Available,
                kind: SettlementLegKind::TradingFee,
            });
        }
        if network_fee > 0 {
            legs.push(SettlementLeg {
                asset_id: NativeAssetId::SunReyCoin,
                from: "bob".to_string(),
                to: fee_to.to_string(),
                quantity: network_fee,
                source: SettlementSource::Available,
                kind: SettlementLegKind::NetworkFee,
            });
        }
        ExchangeSettlementPayload {
            version: SETTLEMENT_TX_VERSION,
            settlement_id: settlement_id.to_string(),
            trade_ids: vec![trade_id.to_string()],
            buyer: "alice".to_string(),
            seller: "bob".to_string(),
            base_asset: NativeAssetId::SunReyCoin,
            base_quantity: 10,
            quote_asset: NativeAssetId::MoonReyCoin,
            quote_quantity: 25,
            reservation_refs: vec![seller_lock.to_string(), buyer_lock.to_string()],
            expiration_height: 10_000,
            policy_version: EXCHANGE_SETTLEMENT_POLICY.to_string(),
            network_id: "net_sunrey_local_dev".to_string(),
            chain_id: "chn_sunrey_local_dev".to_string(),
            nonce,
            legs,
            authority: signed_settlement_auth(settlement_id, nonce),
        }
    }

    fn lock_for(
        ledger: &mut NativeAssetLedger,
        owner: &str,
        asset: NativeAssetId,
        qty: u128,
        lock_id: &str,
        height: u64,
    ) {
        let crypto = TestCrypto;
        let policy = policy();
        let payload = NativeAssetPayload {
            version: 1,
            op: NativeAssetOp::Lock,
            actor_id: owner.to_string(),
            asset_id: asset,
            quantity: qty,
            counterparty: String::new(),
            lock_id: lock_id.to_string(),
            lock_purpose: Some(LockPurpose::ExchangeOrder),
            expiration_height: None,
            authorized_releaser: EXCHANGE_SETTLEMENT_ISSUER.to_string(),
            authorization_id: String::new(),
            issuance_policy: String::new(),
            proof_reference: String::new(),
            economic_unit_label: String::new(),
        };
        apply_native_asset(ledger, &payload, &ctx(height, &crypto, &policy, None)).unwrap();
    }

    #[test]
    fn settlement_adapter_atomic_dvp_and_insufficient_rolls_back() {
        let mut ledger = NativeAssetLedger::development();
        issue(&mut ledger, NativeAssetId::SunReyCoin, "alice", 20, "s1", 1);
        issue(&mut ledger, NativeAssetId::MoonReyCoin, "bob", 30, "s2", 2);
        let crypto = TestCrypto;
        let policy = policy();
        let apply_ctx = ctx(3, &crypto, &policy, None);
        {
            let mut adapter = NativeAssetSettlementAdapter { ledger: &mut ledger, ctx: &apply_ctx };
            adapter
                .atomic_delivery_versus_payment(SettlementDvp {
                    asset_sender: "alice".to_string(),
                    asset_recipient: "bob".to_string(),
                    asset_quantity: AssetQuantity::new(NativeAssetId::SunReyCoin, 10).unwrap(),
                    contra_asset: NativeAssetId::MoonReyCoin,
                    contra_quantity: 25,
                })
                .unwrap();
            let err = adapter
                .atomic_delivery_versus_payment(SettlementDvp {
                    asset_sender: "alice".to_string(),
                    asset_recipient: "bob".to_string(),
                    asset_quantity: AssetQuantity::new(NativeAssetId::SunReyCoin, 10).unwrap(),
                    contra_asset: NativeAssetId::MoonReyCoin,
                    contra_quantity: 25,
                })
                .unwrap_err();
            assert_eq!(err, AssetError::InsufficientAsset);
        }
        assert_eq!(ledger.available("alice", NativeAssetId::SunReyCoin), 10);
        assert_eq!(ledger.available("bob", NativeAssetId::SunReyCoin), 10);
        assert_eq!(ledger.available("bob", NativeAssetId::MoonReyCoin), 5);
        assert_eq!(ledger.available("alice", NativeAssetId::MoonReyCoin), 25);
    }

    #[test]
    fn exchange_settlement_is_atomic_and_replay_protected() {
        let mut ledger = NativeAssetLedger::development();
        issue(&mut ledger, NativeAssetId::SunReyCoin, "bob", 12, "b1", 1);
        issue(&mut ledger, NativeAssetId::MoonReyCoin, "alice", 30, "a1", 2);
        lock_for(&mut ledger, "bob", NativeAssetId::SunReyCoin, 10, "lock-bob", 3);
        lock_for(&mut ledger, "alice", NativeAssetId::MoonReyCoin, 25, "lock-alice", 4);
        ledger.register_exchange_authority(EXCHANGE_SETTLEMENT_ISSUER, vec![0x11; 32]).unwrap();
        let crypto = TestCrypto;
        let policy = policy();
        let settle_ctx = SettlementApplyContext {
            height: 5,
            network_id: "net_sunrey_local_dev",
            chain_id: "chn_sunrey_local_dev",
            crypto: &crypto,
            crypto_policy: &policy,
        };
        let payload = dvp_payload(DvpSpec {
            settlement_id: "set-1",
            trade_id: "trd-1",
            seller_lock: "lock-bob",
            buyer_lock: "lock-alice",
            nonce: 1,
            trading_fee: 1,
            network_fee: 1,
        });
        apply_exchange_settlement(&mut ledger, &payload, &settle_ctx).unwrap();
        assert_eq!(ledger.available("alice", NativeAssetId::SunReyCoin), 10);
        assert_eq!(ledger.available("bob", NativeAssetId::MoonReyCoin), 25);
        assert_eq!(ledger.available("fees", NativeAssetId::MoonReyCoin), 1);
        assert_eq!(ledger.available("fees", NativeAssetId::SunReyCoin), 1);
        assert_eq!(
            apply_exchange_settlement(&mut ledger, &payload, &settle_ctx).unwrap_err(),
            AssetError::SettlementReplay
        );
        let mut replay_trade = dvp_payload(DvpSpec {
            settlement_id: "set-2",
            trade_id: "trd-1",
            seller_lock: "lock-bob",
            buyer_lock: "lock-alice",
            nonce: 2,
            trading_fee: 0,
            network_fee: 0,
        });
        replay_trade.legs.truncate(2);
        assert_eq!(
            apply_exchange_settlement(&mut ledger, &replay_trade, &settle_ctx).unwrap_err(),
            AssetError::TradeAlreadySettled
        );
        ledger.reconcile_all().unwrap();
    }

    #[test]
    fn fabricated_wrong_asset_network_and_authority_rejected() {
        let mut ledger = NativeAssetLedger::development();
        issue(&mut ledger, NativeAssetId::SunReyCoin, "bob", 10, "b2", 1);
        issue(&mut ledger, NativeAssetId::MoonReyCoin, "alice", 25, "a2", 2);
        lock_for(&mut ledger, "bob", NativeAssetId::SunReyCoin, 10, "lock-bob-2", 3);
        lock_for(&mut ledger, "alice", NativeAssetId::MoonReyCoin, 25, "lock-alice-2", 4);
        ledger.register_exchange_authority(EXCHANGE_SETTLEMENT_ISSUER, vec![0x11; 32]).unwrap();
        let crypto = TestCrypto;
        let policy = policy();
        let settle_ctx = SettlementApplyContext {
            height: 5,
            network_id: "net_sunrey_local_dev",
            chain_id: "chn_sunrey_local_dev",
            crypto: &crypto,
            crypto_policy: &policy,
        };
        let mut fabricated = dvp_payload(DvpSpec {
            settlement_id: "set-f",
            trade_id: "trd-f",
            seller_lock: "lock-bob-2",
            buyer_lock: "lock-alice-2",
            nonce: 9,
            trading_fee: 0,
            network_fee: 0,
        });
        fabricated.authority.issuer = "alice".to_string();
        fabricated.authority.signature = fabricated.authority.public_key.clone();
        assert_eq!(
            apply_exchange_settlement(&mut ledger, &fabricated, &settle_ctx).unwrap_err(),
            AssetError::WrongAuthority
        );
        let mut wrong_net = dvp_payload(DvpSpec {
            settlement_id: "set-n",
            trade_id: "trd-n",
            seller_lock: "lock-bob-2",
            buyer_lock: "lock-alice-2",
            nonce: 10,
            trading_fee: 0,
            network_fee: 0,
        });
        wrong_net.network_id = "net_other".to_string();
        wrong_net.authority.network_id = "net_other".to_string();
        wrong_net.authority.signature = wrong_net.authority.public_key.clone();
        assert_eq!(
            apply_exchange_settlement(&mut ledger, &wrong_net, &settle_ctx).unwrap_err(),
            AssetError::WrongNetwork
        );
        let mut wrong_asset = dvp_payload(DvpSpec {
            settlement_id: "set-a",
            trade_id: "trd-a",
            seller_lock: "lock-bob-2",
            buyer_lock: "lock-alice-2",
            nonce: 11,
            trading_fee: 0,
            network_fee: 0,
        });
        wrong_asset.legs[0].asset_id = NativeAssetId::MoonReyCoin;
        assert_eq!(
            apply_exchange_settlement(&mut ledger, &wrong_asset, &settle_ctx).unwrap_err(),
            AssetError::WrongAsset
        );
        let mut short = dvp_payload(DvpSpec {
            settlement_id: "set-s",
            trade_id: "trd-s",
            seller_lock: "lock-missing",
            buyer_lock: "lock-alice-2",
            nonce: 12,
            trading_fee: 0,
            network_fee: 0,
        });
        short.reservation_refs = vec!["lock-missing".to_string(), "lock-alice-2".to_string()];
        assert_eq!(
            apply_exchange_settlement(&mut ledger, &short, &settle_ctx).unwrap_err(),
            AssetError::LockNotFound
        );
        assert_eq!(ledger.available("alice", NativeAssetId::SunReyCoin), 0);
        assert_eq!(ledger.available("bob", NativeAssetId::MoonReyCoin), 0);
    }

    #[test]
    fn settlement_round_trip_and_validators_agree() {
        let mut a = NativeAssetLedger::development();
        issue(&mut a, NativeAssetId::SunReyCoin, "bob", 10, "r1", 1);
        issue(&mut a, NativeAssetId::MoonReyCoin, "alice", 25, "r2", 2);
        lock_for(&mut a, "bob", NativeAssetId::SunReyCoin, 10, "lb", 3);
        lock_for(&mut a, "alice", NativeAssetId::MoonReyCoin, 25, "la", 4);
        a.register_exchange_authority(EXCHANGE_SETTLEMENT_ISSUER, vec![0x11; 32]).unwrap();
        let crypto = TestCrypto;
        let policy = policy();
        let settle_ctx = SettlementApplyContext {
            height: 5,
            network_id: "net_sunrey_local_dev",
            chain_id: "chn_sunrey_local_dev",
            crypto: &crypto,
            crypto_policy: &policy,
        };
        apply_exchange_settlement(
            &mut a,
            &dvp_payload(DvpSpec {
                settlement_id: "set-r",
                trade_id: "trd-r",
                seller_lock: "lb",
                buyer_lock: "la",
                nonce: 1,
                trading_fee: 0,
                network_fee: 0,
            }),
            &settle_ctx,
        )
        .unwrap();
        let b = NativeAssetLedger::decode(&a.canonical_bytes()).unwrap();
        assert_eq!(a.canonical_bytes(), b.canonical_bytes());
        assert_eq!(b.available("alice", NativeAssetId::SunReyCoin), 10);
        assert_eq!(b.available("bob", NativeAssetId::MoonReyCoin), 25);
    }

    fn sample_emit_payload(
        epoch: u64,
        total: u128,
        entries: Vec<DistributionEntry>,
    ) -> EmitEpochPayload {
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

    fn emit_at(ledger: &mut NativeAssetLedger, payload: EmitEpochPayload, height: u64) {
        let crypto = TestCrypto;
        let policy = policy();
        apply_emit_epoch(ledger, &payload, &ctx(height, &crypto, &policy, None)).unwrap();
    }

    #[test]
    fn skyrey_epoch_one_emission_credits_supply() {
        let mut ledger = NativeAssetLedger::with_skyrey();
        let payload = sample_emit_payload(
            1,
            300,
            vec![
                DistributionEntry { recipient: "alice".to_string(), quantity: 100 },
                DistributionEntry { recipient: "bob".to_string(), quantity: 200 },
            ],
        );
        emit_at(&mut ledger, payload, 1);
        assert_eq!(ledger.available("alice", NativeAssetId::SkyReyCoin), 100);
        assert_eq!(ledger.available("bob", NativeAssetId::SkyReyCoin), 200);
        assert_eq!(ledger.supply(NativeAssetId::SkyReyCoin).issued, 300);
        assert_eq!(ledger.skyrey_last_emitted_epoch, 1);
    }

    #[test]
    fn skyrey_emit_epoch_replay_gap_and_distribution_rejected() {
        let mut ledger = NativeAssetLedger::with_skyrey();
        let good = sample_emit_payload(
            1,
            50,
            vec![DistributionEntry { recipient: "alice".to_string(), quantity: 50 }],
        );
        emit_at(&mut ledger, good.clone(), 1);
        let crypto = TestCrypto;
        let policy = policy();
        assert_eq!(
            apply_emit_epoch(&mut ledger, &good, &ctx(2, &crypto, &policy, None)).unwrap_err(),
            AssetError::IssuanceReplay
        );
        let gap = sample_emit_payload(
            3,
            50,
            vec![DistributionEntry { recipient: "alice".to_string(), quantity: 50 }],
        );
        assert_eq!(
            apply_emit_epoch(&mut ledger, &gap, &ctx(3, &crypto, &policy, None)).unwrap_err(),
            AssetError::StatefulInvalid
        );
        let mut sum_bad = good.clone();
        sum_bad.epoch = 2;
        sum_bad.total_quantity = 60;
        assert_eq!(
            apply_emit_epoch(&mut ledger, &sum_bad, &ctx(4, &crypto, &policy, None)).unwrap_err(),
            AssetError::SupplyInconsistency
        );
        let mut root_bad = sample_emit_payload(
            2,
            50,
            vec![DistributionEntry { recipient: "alice".to_string(), quantity: 50 }],
        );
        root_bad.distribution_root = [0u8; 32];
        assert_eq!(
            apply_emit_epoch(&mut ledger, &root_bad, &ctx(5, &crypto, &policy, None)).unwrap_err(),
            AssetError::StatelessInvalid
        );
        let dup = sample_emit_payload(
            2,
            60,
            vec![
                DistributionEntry { recipient: "alice".to_string(), quantity: 30 },
                DistributionEntry { recipient: "alice".to_string(), quantity: 30 },
            ],
        );
        assert_eq!(
            apply_emit_epoch(&mut ledger, &dup, &ctx(6, &crypto, &policy, None)).unwrap_err(),
            AssetError::StatelessInvalid
        );
    }

    #[test]
    fn skyrey_emit_over_cap_and_mainnet_network_rejected() {
        let mut ledger = NativeAssetLedger::with_skyrey();
        let over = sample_emit_payload(
            1,
            SKYREY_EPOCH_CAP_DEVELOPMENT + 1,
            vec![DistributionEntry {
                recipient: "alice".to_string(),
                quantity: SKYREY_EPOCH_CAP_DEVELOPMENT + 1,
            }],
        );
        let crypto = TestCrypto;
        let policy = policy();
        assert_eq!(
            apply_emit_epoch(&mut ledger, &over, &ctx(1, &crypto, &policy, None)).unwrap_err(),
            AssetError::UnauthorizedIssuance
        );
        let payload = sample_emit_payload(
            1,
            10,
            vec![DistributionEntry { recipient: "alice".to_string(), quantity: 10 }],
        );
        let mainnet_ctx = ApplyContext {
            height: 1,
            network_id: "net_sunrey_mainnet",
            chain_id: "chn_sunrey_mainnet",
            environment: "MAINNET",
            production_network_enabled: false,
            protocol_version: 1,
            crypto: &crypto,
            crypto_policy: &policy,
            authorization: None,
        };
        assert_eq!(
            apply_emit_epoch(&mut ledger, &payload, &mainnet_ctx).unwrap_err(),
            AssetError::PolicyDenied
        );
    }

    #[test]
    fn skyrey_faucet_and_generic_issue_refused() {
        assert_eq!(
            faucet_payload(&FaucetRequest {
                asset_id: NativeAssetId::SkyReyCoin,
                recipient: "alice".to_string(),
                quantity: 1,
                authorization_id: "f".to_string(),
            })
            .unwrap_err(),
            AssetError::FaucetForbidden
        );
        let mut ledger = NativeAssetLedger::with_skyrey();
        let crypto = TestCrypto;
        let policy = policy();
        let auth = signed_auth("s1", NativeAssetId::SkyReyCoin, "alice", 1, SUNREY_ISSUANCE_POLICY);
        let payload = NativeAssetPayload {
            version: 1,
            op: NativeAssetOp::Issue,
            actor_id: "issuer".to_string(),
            asset_id: NativeAssetId::SkyReyCoin,
            quantity: 1,
            counterparty: "alice".to_string(),
            lock_id: String::new(),
            lock_purpose: None,
            expiration_height: None,
            authorized_releaser: String::new(),
            authorization_id: "s1".to_string(),
            issuance_policy: SUNREY_ISSUANCE_POLICY.to_string(),
            proof_reference: "p".to_string(),
            economic_unit_label: ECONOMIC_UNIT_LABEL_DEVELOPMENT.to_string(),
        };
        assert_eq!(
            apply_native_asset(&mut ledger, &payload, &ctx(1, &crypto, &policy, Some(&auth)))
                .unwrap_err(),
            AssetError::UnauthorizedIssuance
        );
        let mut wrong_asset = sample_emit_payload(
            1,
            1,
            vec![DistributionEntry { recipient: "alice".to_string(), quantity: 1 }],
        );
        wrong_asset.asset_id = NativeAssetId::SunReyCoin;
        assert_eq!(
            apply_emit_epoch(&mut ledger, &wrong_asset, &ctx(2, &crypto, &policy, None))
                .unwrap_err(),
            AssetError::WrongAsset
        );
    }

    #[test]
    fn mainnet_ledger_canonical_bytes_unchanged_without_skyrey() {
        let mut dual = NativeAssetLedger::development();
        issue(&mut dual, NativeAssetId::SunReyCoin, "alice", 70, "r1", 1);
        let golden = dual.canonical_bytes();
        let round = NativeAssetLedger::decode(&golden).unwrap().canonical_bytes();
        assert_eq!(golden, round);
        let skyrey = NativeAssetLedger::with_skyrey();
        assert_ne!(dual.canonical_bytes(), skyrey.canonical_bytes());
    }

    #[test]
    fn skyrey_ledger_round_trip_with_canonical_extension() {
        let ledger = NativeAssetLedger::for_network("net_sunrey_local_dev");
        let bytes = ledger.canonical_bytes();
        let decoded = NativeAssetLedger::decode(&bytes).unwrap();
        assert!(decoded.registry.skyrey_active_in_registry());
        assert_eq!(decoded.canonical_bytes(), bytes);
    }

    #[test]
    fn emit_epoch_encoding_round_trip_matches_vector() {
        const ROOT_HEX: &str = "6d409519b61dd0b8dc55efa9fa15ab3f9712fb8c06db5d4730aa4aa4893a19b6";
        const GOLDEN_HEX: &str = "000000164e61746976654173736574456d697445706f6368563100000001000000174e41544956455f41535345545f454d49545f45504f43480000000b534b595245595f434f494e000000000000000100000020abababababababababababababababababababababababababababababababab0000000000000000000000000000012c000000206d409519b61dd0b8dc55efa9fa15ab3f9712fb8c06db5d4730aa4aa4893a19b60000000200000005616c6963650000000000000000000000000000006400000003626f62000000000000000000000000000000c800000025736b797265792e656d697373696f6e2e706172616d732e646576656c6f706d656e742e7631";
        let entries = vec![
            DistributionEntry { recipient: "alice".to_string(), quantity: 100 },
            DistributionEntry { recipient: "bob".to_string(), quantity: 200 },
        ];
        let payload = sample_emit_payload(1, 300, entries);
        let encoded = payload.encode();
        let decoded = EmitEpochPayload::decode(&encoded).unwrap();
        assert_eq!(payload, decoded);
        assert_eq!(hex::encode(&encoded), GOLDEN_HEX);
        assert_eq!(hex::encode(payload.distribution_root), ROOT_HEX);
        assert!(EmitEpochPayload::looks_like(&encoded));
        assert!(!NativeAssetPayload::looks_like(&encoded));
    }

    fn apply_skyrey_transfer(
        ledger: &mut NativeAssetLedger,
        from: &str,
        to: &str,
        amount: u128,
        height: u64,
    ) {
        let crypto = TestCrypto;
        let policy = policy();
        let payload = NativeAssetPayload {
            version: 1,
            op: NativeAssetOp::Transfer,
            actor_id: from.to_string(),
            asset_id: NativeAssetId::SkyReyCoin,
            quantity: amount,
            counterparty: to.to_string(),
            lock_id: String::new(),
            lock_purpose: None,
            expiration_height: None,
            authorized_releaser: String::new(),
            authorization_id: String::new(),
            issuance_policy: String::new(),
            proof_reference: String::new(),
            economic_unit_label: String::new(),
        };
        apply_native_asset(ledger, &payload, &ctx(height, &crypto, &policy, None)).unwrap();
    }

    #[test]
    fn skyrey_emit_epoch_supply_identity_property_and_planted_credit_fails() {
        let mut ledger = NativeAssetLedger::with_skyrey();
        let mut seed: u64 = 0xC1A0_C0DE;
        let mut height = 1u64;
        for _ in 0..120 {
            seed = seed.wrapping_mul(1_103_515_245).wrapping_add(12_345);
            let op = seed % 5;
            match op {
                0 => {
                    let amount = u128::from((seed % 50) + 1);
                    ledger.credit_emit_epoch_for_test("verifier", amount).unwrap();
                }
                1 => {
                    if ledger.available("verifier", NativeAssetId::SkyReyCoin) > 0 {
                        let max = ledger.available("verifier", NativeAssetId::SkyReyCoin);
                        let amount = u128::from((seed % 20) + 1).min(max);
                        apply_skyrey_transfer(&mut ledger, "verifier", "pool", amount, height);
                        height += 1;
                    }
                }
                2 => {
                    if ledger.available("pool", NativeAssetId::SkyReyCoin) > 0 {
                        let max = ledger.available("pool", NativeAssetId::SkyReyCoin);
                        let amount = u128::from((seed % 15) + 1).min(max);
                        lock_for(
                            &mut ledger,
                            "pool",
                            NativeAssetId::SkyReyCoin,
                            amount,
                            &format!("lk-{height}"),
                            height,
                        );
                        height += 1;
                    }
                }
                3 => {
                    if !ledger.locks.is_empty() {
                        let lock_id = ledger.locks.keys().next().cloned().unwrap();
                        let lock = ledger.locks.get(&lock_id).unwrap().clone();
                        if lock.asset_id == NativeAssetId::SkyReyCoin
                            && lock.status == LockStatus::Locked
                        {
                            let crypto = TestCrypto;
                            let policy = policy();
                            let payload = NativeAssetPayload {
                                version: 1,
                                op: NativeAssetOp::Unlock,
                                actor_id: lock.owner.clone(),
                                asset_id: NativeAssetId::SkyReyCoin,
                                quantity: lock.quantity,
                                counterparty: String::new(),
                                lock_id: lock_id.clone(),
                                lock_purpose: None,
                                expiration_height: None,
                                authorized_releaser: lock.authorized_releaser.clone(),
                                authorization_id: String::new(),
                                issuance_policy: String::new(),
                                proof_reference: String::new(),
                                economic_unit_label: String::new(),
                            };
                            apply_native_asset(
                                &mut ledger,
                                &payload,
                                &ctx(height, &crypto, &policy, None),
                            )
                            .unwrap();
                            height += 1;
                        }
                    }
                }
                _ => {
                    if ledger.available("verifier", NativeAssetId::SkyReyCoin) > 0 {
                        let max = ledger.available("verifier", NativeAssetId::SkyReyCoin);
                        let amount = u128::from((seed % 10) + 1).min(max);
                        let payload = NativeAssetPayload {
                            version: 1,
                            op: NativeAssetOp::Burn,
                            actor_id: "verifier".to_string(),
                            asset_id: NativeAssetId::SkyReyCoin,
                            quantity: amount,
                            counterparty: String::new(),
                            lock_id: String::new(),
                            lock_purpose: None,
                            expiration_height: None,
                            authorized_releaser: String::new(),
                            authorization_id: String::new(),
                            issuance_policy: String::new(),
                            proof_reference: "HOLDER_BURN".to_string(),
                            economic_unit_label: String::new(),
                        };
                        let crypto = TestCrypto;
                        let policy = policy();
                        apply_native_asset(
                            &mut ledger,
                            &payload,
                            &ctx(height, &crypto, &policy, None),
                        )
                        .unwrap();
                        height += 1;
                    }
                }
            }
            ledger.reconcile_all().unwrap();
            let supply = ledger.supply(NativeAssetId::SkyReyCoin);
            let identity = MonetarySupplyIdentity {
                asset_id: NativeAssetId::SkyReyCoin,
                genesis_allocated: 0,
                issued_post_genesis: supply.issued,
                burned: supply.burned,
                circulating: supply.circulating,
                locked: supply.locked,
                escrowed: 0,
                fee_reserved: 0,
            };
            assert!(identity.reconciles());
        }

        let sun = ledger.supply(NativeAssetId::SunReyCoin);
        let moon = ledger.supply(NativeAssetId::MoonReyCoin);
        assert_eq!(sun.issued, 0);
        assert_eq!(moon.issued, 0);

        let mut bad = ledger.clone();
        let mut sky = bad.supply(NativeAssetId::SkyReyCoin);
        sky.circulating = sky.circulating.saturating_add(1);
        bad.supplies.insert(NativeAssetId::SkyReyCoin, sky);
        assert_eq!(bad.reconcile_all().unwrap_err(), AssetError::SupplyInconsistency);
    }

    #[test]
    fn reconcile_all_covers_every_registered_asset() {
        let ledger = NativeAssetLedger::with_skyrey();
        ledger.reconcile_all().unwrap();
        let ids: Vec<_> = ledger.registry.registered_asset_ids().collect();
        assert_eq!(ids.len(), 3);
        for id in ids {
            assert!(ledger.supplies.contains_key(&id));
        }
    }

    #[test]
    fn skyrey_wise_emit_epoch_v2_matches_settlement_and_rejects_tampering() {
        use crate::emit_epoch::{
            EMIT_EPOCH_TX_VERSION_V2, SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
        };
        use crate::skyrey_settlement::{
            PseudonymAddressMapping, SettlementContribution, SkyReySettlementAnchorPayload,
        };
        use crate::wise::wise_emission_total;
        use sunrey_protocol::{TESTNET_1_CHAIN_ID, TESTNET_1_NETWORK_ID};

        let crypto = TestCrypto;
        let policy = policy();
        let testnet_ctx = |height| ApplyContext {
            height,
            network_id: TESTNET_1_NETWORK_ID,
            chain_id: TESTNET_1_CHAIN_ID,
            environment: "simulation",
            production_network_enabled: false,
            protocol_version: 1,
            crypto: &crypto,
            crypto_policy: &policy,
            authorization: None,
        };
        let params = wise_parameter_set(SKYREY_TESTNET_PARAMETER_SET_VERSION_V3, 1).unwrap();
        let contributions = vec![
            SettlementContribution {
                epoch_pseudonym: "ver.epo.pseudonym.alpha".into(),
                delta_r_minor: 600_000,
            },
            SettlementContribution {
                epoch_pseudonym: "ver.epo.pseudonym.beta".into(),
                delta_r_minor: 400_000,
            },
        ];
        let mappings = vec![
            PseudonymAddressMapping {
                epoch_pseudonym: "ver.epo.pseudonym.alpha".into(),
                testnet_address: "tn1_addr_alice".into(),
            },
            PseudonymAddressMapping {
                epoch_pseudonym: "ver.epo.pseudonym.beta".into(),
                testnet_address: "tn1_addr_bob".into(),
            },
        ];
        let emission_record_digest = [0x11; 32];
        let anchor_payload = SkyReySettlementAnchorPayload {
            settlement_epoch: 1,
            settlement_id: "civic.settlement.test.001".into(),
            recorded_at_utc: "2026-12-20T00:00:00.000Z".into(),
            emission_record_digest,
            parameter_set_version: SKYREY_TESTNET_PARAMETER_SET_VERSION_V3.to_string(),
            contributions: contributions.clone(),
            mappings: mappings.clone(),
        };
        let anchored_template = anchor_payload.verify_body(&params).unwrap();
        let mut ledger = NativeAssetLedger::with_skyrey();
        let anchor_height = params.blocks_per_epoch.saturating_mul(anchor_payload.settlement_epoch);
        anchor_as_test_authority(&mut ledger, &anchor_payload, &testnet_ctx(anchor_height))
            .unwrap();
        let w_q32 = crate::skyrey_settlement::aggregate_w_q32(&contributions).unwrap();
        let emission_total = wise_emission_total(w_q32, &params).unwrap();
        assert_eq!(emission_total, 500_000);
        let share_pairs: Vec<(String, u128)> = crate::wise::wise_split_for_parameter_set(
            SKYREY_TESTNET_PARAMETER_SET_VERSION,
            &contributions
                .iter()
                .map(|c| (c.epoch_pseudonym.clone(), c.delta_r_minor))
                .collect::<Vec<_>>(),
            emission_total,
        )
        .unwrap()
        .into_iter()
        .map(|s| (s.epoch_pseudonym, s.quantity))
        .collect();
        let distribution_root =
            crate::skyrey_settlement::settlement_distribution_root_digest(&mappings, &share_pairs)
                .unwrap();
        let mut distribution: Vec<DistributionEntry> = vec![
            DistributionEntry { recipient: "tn1_addr_alice".into(), quantity: 300_000 },
            DistributionEntry { recipient: "tn1_addr_bob".into(), quantity: 200_000 },
        ];
        distribution.sort_by(|a, b| a.recipient.cmp(&b.recipient));
        let emit_payload = EmitEpochPayload {
            version: EMIT_EPOCH_TX_VERSION_V2,
            asset_id: NativeAssetId::SkyReyCoin,
            epoch: 1,
            settlement_root_digest: Some(anchored_template.settlement_root_digest),
            voucher_issuance_manifest_digest: None,
            emission_record_digest,
            total_quantity: emission_total,
            distribution_root,
            distribution: distribution.clone(),
            contributions: contributions.clone(),
            parameter_set_version: SKYREY_TESTNET_PARAMETER_SET_VERSION_V3.to_string(),
        };
        let emit_height = anchor_height.saturating_add(params.emission_delay_blocks);
        let mut bad_contribution = emit_payload.clone();
        bad_contribution.contributions[0].delta_r_minor += 1;
        assert_eq!(
            DevelopmentSkyReyEmissionAuthority
                .verify_epoch_emission(
                    &bad_contribution,
                    &ledger,
                    TESTNET_1_NETWORK_ID,
                    false,
                    emit_height,
                )
                .unwrap_err(),
            AssetError::StatelessInvalid
        );
        apply_emit_epoch(&mut ledger, &emit_payload, &testnet_ctx(emit_height)).unwrap();
        let release_height = emit_height.saturating_add(params.challenge_window_blocks);
        ledger.release_mature_challenge_holds(release_height).unwrap();
        assert_eq!(ledger.available("tn1_addr_alice", NativeAssetId::SkyReyCoin), 300_000);
        assert_eq!(ledger.available("tn1_addr_bob", NativeAssetId::SkyReyCoin), 200_000);

        let mut bad_total = emit_payload.clone();
        bad_total.epoch = 2;
        bad_total.total_quantity += 1;
        assert_eq!(
            DevelopmentSkyReyEmissionAuthority
                .verify_epoch_emission(&bad_total, &ledger, TESTNET_1_NETWORK_ID, false, 3)
                .unwrap_err(),
            AssetError::SupplyInconsistency
        );

        let mut bad_share = emit_payload.clone();
        bad_share.epoch = 2;
        bad_share.distribution[0].quantity += 1;
        bad_share.distribution[1].quantity -= 1;
        assert_eq!(
            DevelopmentSkyReyEmissionAuthority
                .verify_epoch_emission(&bad_share, &ledger, TESTNET_1_NETWORK_ID, false, 3)
                .unwrap_err(),
            AssetError::StatelessInvalid
        );

        let v1_on_testnet = sample_emit_payload(
            2,
            10,
            vec![DistributionEntry { recipient: "x".into(), quantity: 10 }],
        );
        assert_eq!(
            DevelopmentSkyReyEmissionAuthority
                .verify_epoch_emission(&v1_on_testnet, &ledger, TESTNET_1_NETWORK_ID, false, 3)
                .unwrap_err(),
            AssetError::PolicyDenied
        );
    }

    #[test]
    fn skyrey_testnet_v3_cap_declines_and_rejects_parameter_mismatch() {
        use crate::emit_epoch::EMIT_EPOCH_TX_VERSION_V2;
        use crate::skyrey_emission_schedule::{
            skyrey_testnet_v3_epoch_cap, SKYREY_TESTNET_PARAMETER_SET_VERSION_V2,
            SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
        };
        use crate::skyrey_settlement::{
            PseudonymAddressMapping, SettlementContribution, SkyReySettlementAnchorPayload,
        };
        use sunrey_protocol::{TESTNET_1_CHAIN_ID, TESTNET_1_NETWORK_ID};

        assert_eq!(
            skyrey_testnet_v3_epoch_cap(1).unwrap(),
            skyrey_testnet_v3_epoch_cap(52).unwrap()
        );
        assert_eq!(skyrey_testnet_v3_epoch_cap(53).unwrap(), 9_900_000_000_000u128);

        let crypto = TestCrypto;
        let policy = policy();
        let testnet_ctx = |height| ApplyContext {
            height,
            network_id: TESTNET_1_NETWORK_ID,
            chain_id: TESTNET_1_CHAIN_ID,
            environment: "simulation",
            production_network_enabled: false,
            protocol_version: 1,
            crypto: &crypto,
            crypto_policy: &policy,
            authorization: None,
        };
        let contributions = vec![SettlementContribution {
            epoch_pseudonym: "ver.epo.pseudonym.only".into(),
            delta_r_minor: 2_000_000,
        }];
        let mappings = vec![PseudonymAddressMapping {
            epoch_pseudonym: "ver.epo.pseudonym.only".into(),
            testnet_address: "tn1_addr_only".into(),
        }];
        let emission_record_digest = [0x22; 32];
        let anchor_v3 = SkyReySettlementAnchorPayload {
            settlement_epoch: 1,
            settlement_id: "civic.settlement.v3.001".into(),
            recorded_at_utc: "2026-12-20T12:00:00.000Z".into(),
            emission_record_digest,
            parameter_set_version: SKYREY_TESTNET_PARAMETER_SET_VERSION_V3.to_string(),
            contributions: contributions.clone(),
            mappings: mappings.clone(),
        };
        let params_v3 = wise_parameter_set(SKYREY_TESTNET_PARAMETER_SET_VERSION_V3, 1).unwrap();
        let anchored = anchor_v3.verify_body(&params_v3).unwrap();
        let mut ledger = NativeAssetLedger::with_skyrey();
        let anchor_height = params_v3.blocks_per_epoch.saturating_mul(anchor_v3.settlement_epoch);
        anchor_as_test_authority(&mut ledger, &anchor_v3, &testnet_ctx(anchor_height)).unwrap();

        let w_q32 = crate::skyrey_settlement::aggregate_w_q32(&contributions).unwrap();
        let emission_total = crate::wise::wise_emission_total(w_q32, &params_v3).unwrap();
        let share_pairs: Vec<(String, u128)> = crate::wise::wise_split(
            &contributions
                .iter()
                .map(|c| (c.epoch_pseudonym.clone(), c.delta_r_minor))
                .collect::<Vec<_>>(),
            emission_total,
        )
        .unwrap()
        .into_iter()
        .map(|s| (s.epoch_pseudonym, s.quantity))
        .collect();
        let distribution_root =
            crate::skyrey_settlement::settlement_distribution_root_digest(&mappings, &share_pairs)
                .unwrap();
        let emit_v2_mismatch = EmitEpochPayload {
            version: EMIT_EPOCH_TX_VERSION_V2,
            asset_id: NativeAssetId::SkyReyCoin,
            epoch: 1,
            settlement_root_digest: Some(anchored.settlement_root_digest),
            voucher_issuance_manifest_digest: None,
            emission_record_digest,
            total_quantity: emission_total,
            distribution_root,
            distribution: vec![DistributionEntry {
                recipient: "tn1_addr_only".into(),
                quantity: emission_total,
            }],
            contributions: contributions.clone(),
            parameter_set_version: SKYREY_TESTNET_PARAMETER_SET_VERSION_V2.to_string(),
        };
        let emit_height = anchor_height.saturating_add(params_v3.emission_delay_blocks);
        assert_eq!(
            DevelopmentSkyReyEmissionAuthority
                .verify_epoch_emission(
                    &emit_v2_mismatch,
                    &ledger,
                    TESTNET_1_NETWORK_ID,
                    false,
                    emit_height,
                )
                .unwrap_err(),
            AssetError::UnauthorizedIssuance
        );
    }

    #[test]
    fn skyrey_burn_categories_recorded_and_epoch_reports_reconcile() {
        let mut ledger = NativeAssetLedger::with_skyrey();
        let crypto = TestCrypto;
        let policy = policy();
        let ctx_dev = |h| ctx(h, &crypto, &policy, None);

        let e1 = sample_emit_payload(
            1,
            300,
            vec![
                DistributionEntry { recipient: "alice".into(), quantity: 200 },
                DistributionEntry { recipient: "bob".into(), quantity: 100 },
            ],
        );
        apply_emit_epoch(&mut ledger, &e1, &ctx_dev(1)).unwrap();

        let holder_burn = NativeAssetPayload {
            version: 1,
            op: NativeAssetOp::Burn,
            actor_id: "alice".to_string(),
            asset_id: NativeAssetId::SkyReyCoin,
            quantity: 50,
            counterparty: String::new(),
            lock_id: String::new(),
            lock_purpose: None,
            expiration_height: None,
            authorized_releaser: String::new(),
            authorization_id: String::new(),
            issuance_policy: String::new(),
            proof_reference: "HOLDER_BURN".to_string(),
            economic_unit_label: String::new(),
        };
        apply_native_asset(&mut ledger, &holder_burn, &ctx_dev(2)).unwrap();

        apply_skyrey_transfer(&mut ledger, "alice", SKYREY_PROTOCOL_SINK_ACCOUNT, 10, 2);
        let sink_burn = NativeAssetPayload {
            proof_reference: "PROTOCOL_SINK".to_string(),
            actor_id: SKYREY_PROTOCOL_SINK_ACCOUNT.to_string(),
            quantity: 10,
            ..holder_burn.clone()
        };
        apply_native_asset(&mut ledger, &sink_burn, &ctx_dev(3)).unwrap();

        let e2 = sample_emit_payload(
            2,
            200,
            vec![DistributionEntry { recipient: "alice".into(), quantity: 200 }],
        );
        apply_emit_epoch(&mut ledger, &e2, &ctx_dev(4)).unwrap();

        let reversal_burn = NativeAssetPayload {
            actor_id: "bob".to_string(),
            quantity: 25,
            proof_reference: "REVERSAL".to_string(),
            authorization_id: "civic.reversal.p2_8.fixture".to_string(),
            ..holder_burn.clone()
        };
        apply_native_asset(&mut ledger, &reversal_burn, &ctx_dev(5)).unwrap();

        let supply = ledger.supply(NativeAssetId::SkyReyCoin);
        let burned_recorded: u128 = ledger
            .burns
            .values()
            .filter(|b| b.asset_id == NativeAssetId::SkyReyCoin)
            .map(|b| b.quantity)
            .sum();
        assert_eq!(supply.burned, burned_recorded);
        assert_eq!(supply.burned, 85);
        assert_eq!(supply.issued, 500);

        let reports = ledger.skyrey_epoch_supply_reports();
        assert_eq!(reports.len(), 2);
        assert_eq!(reports[0].burned_holder, "50");
        assert_eq!(reports[0].burned_protocol_sink, "10");
        assert_eq!(reports[1].burned_reversal, "25");

        let epoch_burn_sum: u128 = reports
            .iter()
            .map(|r| {
                r.burned_holder.parse::<u128>().unwrap()
                    + r.burned_reversal.parse::<u128>().unwrap()
                    + r.burned_protocol_sink.parse::<u128>().unwrap()
            })
            .sum();
        assert_eq!(epoch_burn_sum, supply.burned);
        ledger.reconcile_all().unwrap();
    }

    fn sample_emit_v2_payload(
        epoch: u64,
        total: u128,
        entries: Vec<DistributionEntry>,
    ) -> EmitEpochPayload {
        let root = distribution_merkle_root(&entries).unwrap();
        EmitEpochPayload {
            version: EMIT_EPOCH_TX_VERSION_V2,
            asset_id: NativeAssetId::SkyReyCoin,
            epoch,
            settlement_root_digest: None,
            voucher_issuance_manifest_digest: None,
            emission_record_digest: [0xcd; 32],
            total_quantity: total,
            distribution_root: root,
            distribution: entries,
            contributions: Vec::new(),
            parameter_set_version: SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION_V2.to_string(),
        }
    }

    #[test]
    fn skyrey_v2_challenge_hold_release_and_reversal() {
        let mut ledger = NativeAssetLedger::with_skyrey();
        let emission_height = 100u64;
        let window = skyrey_challenge_window_blocks("net_sunrey_testnet_1", false);
        let release_height = emission_height + window;
        emit_at(
            &mut ledger,
            sample_emit_v2_payload(
                1,
                150,
                vec![
                    DistributionEntry { recipient: "alice".to_string(), quantity: 100 },
                    DistributionEntry { recipient: "bob".to_string(), quantity: 50 },
                ],
            ),
            emission_height,
        );
        assert_eq!(ledger.available("alice", NativeAssetId::SkyReyCoin), 0);
        ledger.release_mature_challenge_holds(release_height).unwrap();
        assert_eq!(ledger.available("alice", NativeAssetId::SkyReyCoin), 100);

        let mut ledger2 = NativeAssetLedger::with_skyrey();
        emit_at(
            &mut ledger2,
            sample_emit_v2_payload(
                1,
                100,
                vec![DistributionEntry { recipient: "alice".to_string(), quantity: 100 }],
            ),
            10,
        );
        let crypto = TestCrypto;
        let policy = policy();
        apply_civic_settlement_reversal(
            &mut ledger2,
            &CivicSettlementReversalPayload {
                version: CIVIC_SETTLEMENT_REVERSAL_TX_VERSION,
                reversal_id: "rev-1".to_string(),
                epoch: 1,
                reason_code: "OVER_PAYMENT_CORRECTION".to_string(),
                corrected_distribution: vec![DistributionEntry {
                    recipient: "alice".to_string(),
                    quantity: 60,
                }],
                corrected_settlement_contributions: Vec::new(),
                settlement_authority: SKYREY_CIVIC_SETTLEMENT_ISSUER.to_string(),
                evidence_digest: [0xee; 32],
            },
            None,
            &CivicSettlementApplyContext {
                height: 11,
                network_id: "net_sunrey_local_dev",
                chain_id: "chn_sunrey_local_dev",
                production_network_enabled: false,
                crypto: &crypto,
                crypto_policy: &policy,
            },
        )
        .unwrap();
        assert_eq!(ledger2.supply(NativeAssetId::SkyReyCoin).burned, 40);
        ledger2.reconcile_all().unwrap();
    }

    fn signed_reversal_auth(
        reversal_id: &str,
        epoch: u64,
        network_id: &str,
        chain_id: &str,
    ) -> IssuanceAuthorization {
        let mut auth = IssuanceAuthorization {
            authorization_id: reversal_id.to_string(),
            asset_id: NativeAssetId::SkyReyCoin,
            recipient: format!("epoch:{epoch}"),
            quantity: 1,
            issuance_policy: SKYREY_CIVIC_SETTLEMENT_REVERSAL_POLICY.to_string(),
            proof_reference: format!("civic.reversal.epoch:{epoch}"),
            governance_policy_reference: "gov.civic.reversal.testnet.v2".to_string(),
            expiration_height: 10_000_000,
            issuer: SKYREY_CIVIC_SETTLEMENT_ISSUER_TESTNET.to_string(),
            suite_id: "TEST_SUITE".to_string(),
            algorithm_id: "TEST_ALG".to_string(),
            public_key: vec![0x11; 32],
            signature: vec![0x11; 32],
            network_id: network_id.to_string(),
            chain_id: chain_id.to_string(),
        };
        auth.signature = auth.public_key.clone();
        auth
    }

    fn apply_testnet_v3_emit(
        ledger: &mut NativeAssetLedger,
        ctx: &ApplyContext<'_>,
        parameter_set: &str,
        contributions: &[SettlementContribution],
        mappings: &[PseudonymAddressMapping],
        emission_height: u64,
    ) -> EmitEpochPayload {
        use crate::emit_epoch::{
            EMIT_EPOCH_TX_VERSION_V2, SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
        };

        let epoch = ledger.skyrey_last_emitted_epoch + 1;
        let params = wise_parameter_set(parameter_set, epoch).unwrap();
        let emission_record_digest = [0x21; 32];
        let anchor_payload = SkyReySettlementAnchorPayload {
            settlement_epoch: ledger.skyrey_last_emitted_epoch + 1,
            settlement_id: format!(
                "civic.settlement.test.{}",
                ledger.skyrey_last_emitted_epoch + 1
            ),
            recorded_at_utc: "2026-12-20T12:00:00.000Z".into(),
            emission_record_digest,
            parameter_set_version: parameter_set.to_string(),
            contributions: contributions.to_vec(),
            mappings: mappings.to_vec(),
        };
        let anchored_template = anchor_payload.verify_body(&params).unwrap();
        anchor_as_test_authority(ledger, &anchor_payload, ctx).unwrap();
        let w_q32 = crate::skyrey_settlement::aggregate_w_q32(contributions).unwrap();
        let emission_total = wise_emission_total(w_q32, &params).unwrap();
        let share_pairs: Vec<(String, u128)> = wise_split(
            &contributions
                .iter()
                .map(|c| (c.epoch_pseudonym.clone(), c.delta_r_minor))
                .collect::<Vec<_>>(),
            emission_total,
        )
        .unwrap()
        .into_iter()
        .map(|s| (s.epoch_pseudonym, s.quantity))
        .collect();
        let distribution_root =
            crate::skyrey_settlement::settlement_distribution_root_digest(mappings, &share_pairs)
                .unwrap();
        let mut distribution: Vec<DistributionEntry> = mappings
            .iter()
            .map(|m| {
                let qty = share_pairs
                    .iter()
                    .find(|(p, _)| *p == m.epoch_pseudonym)
                    .map(|(_, q)| *q)
                    .unwrap_or(0);
                DistributionEntry { recipient: m.testnet_address.clone(), quantity: qty }
            })
            .collect();
        distribution.sort_by(|a, b| a.recipient.cmp(&b.recipient));
        let emit_payload = EmitEpochPayload {
            version: EMIT_EPOCH_TX_VERSION_V2,
            asset_id: NativeAssetId::SkyReyCoin,
            epoch: ledger.skyrey_last_emitted_epoch + 1,
            settlement_root_digest: Some(anchored_template.settlement_root_digest),
            voucher_issuance_manifest_digest: None,
            emission_record_digest,
            total_quantity: emission_total,
            distribution_root,
            distribution: distribution.clone(),
            contributions: contributions.to_vec(),
            parameter_set_version: if parameter_set == SKYREY_TESTNET_PARAMETER_SET_VERSION_V3 {
                SKYREY_TESTNET_PARAMETER_SET_VERSION_V3.to_string()
            } else {
                parameter_set.to_string()
            },
        };
        let emit_height = emission_height.max(ctx.height + params.emission_delay_blocks);
        let emit_ctx = ApplyContext {
            height: emit_height,
            network_id: ctx.network_id,
            chain_id: ctx.chain_id,
            environment: ctx.environment,
            production_network_enabled: ctx.production_network_enabled,
            protocol_version: ctx.protocol_version,
            crypto: ctx.crypto,
            crypto_policy: ctx.crypto_policy,
            authorization: ctx.authorization,
        };
        apply_emit_epoch(ledger, &emit_payload, &emit_ctx).unwrap();
        emit_payload
    }

    #[test]
    fn skyrey_reversal_with_self_generated_key_rejected() {
        use sunrey_protocol::{TESTNET_1_CHAIN_ID, TESTNET_1_NETWORK_ID};

        let crypto = TestCrypto;
        let policy = policy();
        let mut anchor_ctx = ApplyContext {
            height: 0,
            network_id: TESTNET_1_NETWORK_ID,
            chain_id: TESTNET_1_CHAIN_ID,
            environment: "simulation",
            production_network_enabled: false,
            protocol_version: 1,
            crypto: &crypto,
            crypto_policy: &policy,
            authorization: None,
        };
        anchor_ctx.height = crate::emit_epoch::SKYREY_TESTNET_BLOCKS_PER_EPOCH_V3;
        let civic_ctx = CivicSettlementApplyContext {
            height: 3,
            network_id: TESTNET_1_NETWORK_ID,
            chain_id: TESTNET_1_CHAIN_ID,
            production_network_enabled: false,
            crypto: &crypto,
            crypto_policy: &policy,
        };
        let contributions = vec![
            SettlementContribution {
                epoch_pseudonym: "ver.epo.pseudonym.alpha".into(),
                delta_r_minor: 600_000,
            },
            SettlementContribution {
                epoch_pseudonym: "ver.epo.pseudonym.beta".into(),
                delta_r_minor: 400_000,
            },
        ];
        let mappings = vec![
            PseudonymAddressMapping {
                epoch_pseudonym: "ver.epo.pseudonym.alpha".into(),
                testnet_address: "tn1_addr_alice".into(),
            },
            PseudonymAddressMapping {
                epoch_pseudonym: "ver.epo.pseudonym.beta".into(),
                testnet_address: "tn1_addr_bob".into(),
            },
        ];
        let mut ledger = NativeAssetLedger::with_skyrey();
        apply_testnet_v3_emit(
            &mut ledger,
            &anchor_ctx,
            SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
            &contributions,
            &mappings,
            2,
        );
        let reversal = CivicSettlementReversalPayload {
            version: CIVIC_SETTLEMENT_REVERSAL_TX_VERSION_V2,
            reversal_id: "civic.reversal.self-generated".into(),
            epoch: 1,
            reason_code: "OVER_PAYMENT_CORRECTION".into(),
            corrected_distribution: Vec::new(),
            corrected_settlement_contributions: vec![SettlementContribution {
                epoch_pseudonym: "ver.epo.pseudonym.alpha".into(),
                delta_r_minor: 300_000,
            }],
            settlement_authority: String::new(),
            evidence_digest: [0x42; 32],
        };
        // A self-generated key produces a signature that verifies under its own
        // public key, names the right issuer and policy, and is still rejected.
        let mut forged = signed_reversal_auth(
            &reversal.reversal_id,
            1,
            TESTNET_1_NETWORK_ID,
            TESTNET_1_CHAIN_ID,
        );
        forged.public_key = vec![0x22; 32];
        forged.signature = forged.public_key.clone();
        let root_before = ledger.canonical_bytes();
        assert_eq!(
            apply_civic_settlement_reversal(&mut ledger, &reversal, Some(&forged), &civic_ctx),
            Err(AssetError::UnauthorizedCivicSettlement)
        );
        assert_eq!(ledger.canonical_bytes(), root_before);

        // The registered settlement authority key is accepted.
        let genuine = signed_reversal_auth(
            &reversal.reversal_id,
            1,
            TESTNET_1_NETWORK_ID,
            TESTNET_1_CHAIN_ID,
        );
        apply_civic_settlement_reversal(&mut ledger, &reversal, Some(&genuine), &civic_ctx)
            .unwrap();
    }

    #[test]
    fn skyrey_anchor_rejected_without_registered_signer_and_registry_fails_closed() {
        let ledger = NativeAssetLedger::with_skyrey();
        assert!(ledger.skyrey_settlement_authorities.is_empty());
        assert_eq!(
            ledger.require_skyrey_settlement_authority(
                crate::skyrey_authorities::SKYREY_SETTLEMENT_AUTHORITY_ISSUER,
                &[0x11; 32],
            ),
            Err(AssetError::WrongAuthority)
        );
        assert_eq!(
            ledger.require_civic_evidence_anchor_authority(
                SKYREY_CIVIC_EVIDENCE_ANCHOR_ISSUER_TESTNET,
                &[0x11; 32],
            ),
            Err(AssetError::UnauthorizedCivicEvidenceAnchor)
        );
        assert_eq!(
            crate::skyrey_authorities::require_registered_settlement_signer(
                &ledger,
                &[&[0x11; 32]]
            ),
            Err(AssetError::UnauthorizedIssuance)
        );
        let testnet = NativeAssetLedger::for_network("net_sunrey_testnet_1");
        assert_eq!(
            crate::skyrey_authorities::require_registered_settlement_signer(
                &testnet,
                &[&[0x22; 32]]
            ),
            Err(AssetError::WrongAuthority)
        );
        assert!(NativeAssetLedger::for_network("net_sunrey_mainnet")
            .skyrey_settlement_authorities
            .is_empty());
    }

    #[test]
    fn skyrey_authority_manifest_keys_match_dev_key_derivation() {
        use sha2::{Digest, Sha256};
        for (label, expected) in [
            (
                crate::skyrey_authorities::SKYREY_SETTLEMENT_AUTHORITY_DEV_LABEL,
                crate::skyrey_authorities::TESTNET_SKYREY_SETTLEMENT_AUTHORITY_PUBLIC_KEY_HEX,
            ),
            (
                crate::skyrey_authorities::CIVIC_EVIDENCE_ANCHOR_AUTHORITY_DEV_LABEL,
                crate::skyrey_authorities::TESTNET_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_PUBLIC_KEY_HEX,
            ),
        ] {
            let digest = Sha256::digest(
                format!("SUNREY_CONSENSUS_DEV_KEY_{label}_NOT_FOR_PRODUCTION").as_bytes(),
            );
            let mut seed = [0u8; 32];
            seed.copy_from_slice(&digest);
            let public = sunrey_crypto::SigningSecret::from_bytes(seed).public_key();
            assert_eq!(hex::encode(public), expected, "manifest key for {label}");
        }
        let testnet = NativeAssetLedger::for_network("net_sunrey_testnet_1");
        assert_eq!(
            hex::encode(
                &testnet.skyrey_settlement_authorities
                    [crate::skyrey_authorities::SKYREY_SETTLEMENT_AUTHORITY_ISSUER]
            ),
            crate::skyrey_authorities::TESTNET_SKYREY_SETTLEMENT_AUTHORITY_PUBLIC_KEY_HEX
        );
    }

    #[test]
    fn skyrey_testnet_v3_reversals_burn_overpays_and_replay_roots_stable() {
        use sunrey_protocol::{TESTNET_1_CHAIN_ID, TESTNET_1_NETWORK_ID};

        let crypto = TestCrypto;
        let policy = policy();
        let base_ctx = ApplyContext {
            height: 0,
            network_id: TESTNET_1_NETWORK_ID,
            chain_id: TESTNET_1_CHAIN_ID,
            environment: "simulation",
            production_network_enabled: false,
            protocol_version: 1,
            crypto: &crypto,
            crypto_policy: &policy,
            authorization: None,
        };
        let civic_ctx = |height: u64| CivicSettlementApplyContext {
            height,
            network_id: TESTNET_1_NETWORK_ID,
            chain_id: TESTNET_1_CHAIN_ID,
            production_network_enabled: false,
            crypto: &crypto,
            crypto_policy: &policy,
        };

        let original_contributions = vec![
            SettlementContribution {
                epoch_pseudonym: "ver.epo.pseudonym.alpha".into(),
                delta_r_minor: 600_000,
            },
            SettlementContribution {
                epoch_pseudonym: "ver.epo.pseudonym.beta".into(),
                delta_r_minor: 400_000,
            },
        ];
        let mappings = vec![
            PseudonymAddressMapping {
                epoch_pseudonym: "ver.epo.pseudonym.alpha".into(),
                testnet_address: "tn1_addr_alice".into(),
            },
            PseudonymAddressMapping {
                epoch_pseudonym: "ver.epo.pseudonym.beta".into(),
                testnet_address: "tn1_addr_bob".into(),
            },
        ];
        let corrected_contributions = vec![
            SettlementContribution {
                epoch_pseudonym: "ver.epo.pseudonym.alpha".into(),
                delta_r_minor: 300_000,
            },
            SettlementContribution {
                epoch_pseudonym: "ver.epo.pseudonym.beta".into(),
                delta_r_minor: 400_000,
            },
        ];

        let mut ledger_a = NativeAssetLedger::with_skyrey();
        let mut anchor_ctx = base_ctx;
        anchor_ctx.height = crate::emit_epoch::SKYREY_TESTNET_BLOCKS_PER_EPOCH_V3;
        let emit_payload = apply_testnet_v3_emit(
            &mut ledger_a,
            &anchor_ctx,
            SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
            &original_contributions,
            &mappings,
            2,
        );
        assert_eq!(emit_payload.total_quantity, 500_000);
        let supply_before = ledger_a.supply(NativeAssetId::SkyReyCoin);
        use sha2::{Digest, Sha256};
        let ledger_root = |ledger: &NativeAssetLedger| -> [u8; 32] {
            Sha256::digest(ledger.canonical_bytes()).into()
        };
        let root_before = ledger_root(&ledger_a);

        let reversal_payload = CivicSettlementReversalPayload {
            version: CIVIC_SETTLEMENT_REVERSAL_TX_VERSION_V2,
            reversal_id: "civic.reversal.test.001".into(),
            epoch: 1,
            reason_code: "OVER_PAYMENT_CORRECTION".into(),
            corrected_distribution: Vec::new(),
            corrected_settlement_contributions: corrected_contributions.clone(),
            settlement_authority: String::new(),
            evidence_digest: [0x42; 32],
        };
        let auth = signed_reversal_auth(
            "civic.reversal.test.001",
            1,
            TESTNET_1_NETWORK_ID,
            TESTNET_1_CHAIN_ID,
        );
        apply_civic_settlement_reversal(
            &mut ledger_a,
            &reversal_payload,
            Some(&auth),
            &civic_ctx(3),
        )
        .unwrap();
        assert_eq!(ledger_a.supply(NativeAssetId::SkyReyCoin).burned, 150_000);
        assert_eq!(
            ledger_a.locks[&NativeAssetLedger::skyrey_challenge_lock_id(1, "tn1_addr_alice")]
                .quantity,
            150_000
        );
        assert_eq!(
            ledger_a.locks[&NativeAssetLedger::skyrey_challenge_lock_id(1, "tn1_addr_bob")]
                .quantity,
            200_000
        );
        ledger_a.reconcile_all().unwrap();
        let reports = ledger_a.skyrey_epoch_supply_reports();
        assert_eq!(reports[0].burned_reversal, "150000");

        let mut ledger_reject = ledger_a.clone();
        let mut increase_share = reversal_payload.clone();
        increase_share.reversal_id = "civic.reversal.test.bad-share".into();
        increase_share.corrected_settlement_contributions = vec![
            SettlementContribution {
                epoch_pseudonym: "ver.epo.pseudonym.alpha".into(),
                delta_r_minor: 900_000,
            },
            SettlementContribution {
                epoch_pseudonym: "ver.epo.pseudonym.beta".into(),
                delta_r_minor: 100_000,
            },
        ];
        let bad_auth = signed_reversal_auth(
            "civic.reversal.test.bad-share",
            1,
            TESTNET_1_NETWORK_ID,
            TESTNET_1_CHAIN_ID,
        );
        assert_eq!(
            apply_civic_settlement_reversal(
                &mut ledger_reject,
                &increase_share,
                Some(&bad_auth),
                &civic_ctx(4),
            )
            .unwrap_err(),
            AssetError::StatelessInvalid
        );

        let mut ledger_replay_auth = ledger_a.clone();
        assert_eq!(
            apply_civic_settlement_reversal(
                &mut ledger_replay_auth,
                &reversal_payload,
                Some(&auth),
                &civic_ctx(4),
            )
            .unwrap_err(),
            AssetError::ReversalReplay
        );

        let mut ledger_after_release = NativeAssetLedger::with_skyrey();
        let emit2 = apply_testnet_v3_emit(
            &mut ledger_after_release,
            &anchor_ctx,
            SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
            &original_contributions,
            &mappings,
            2,
        );
        let _ = emit2;
        let release_height = 2 + skyrey_challenge_window_blocks(TESTNET_1_NETWORK_ID, false);
        ledger_after_release.release_mature_challenge_holds(release_height).unwrap();
        let auth_late = signed_reversal_auth(
            "civic.reversal.test.late",
            1,
            TESTNET_1_NETWORK_ID,
            TESTNET_1_CHAIN_ID,
        );
        let late_payload = CivicSettlementReversalPayload {
            reversal_id: "civic.reversal.test.late".into(),
            ..reversal_payload.clone()
        };
        assert_eq!(
            apply_civic_settlement_reversal(
                &mut ledger_after_release,
                &late_payload,
                Some(&auth_late),
                &civic_ctx(release_height),
            )
            .unwrap_err(),
            AssetError::ReversalWindowClosed
        );

        let mut ledger_unknown = NativeAssetLedger::with_skyrey();
        let unknown_payload = CivicSettlementReversalPayload {
            epoch: 99,
            reversal_id: "civic.reversal.test.unknown-epoch".into(),
            ..reversal_payload.clone()
        };
        let auth_unknown = signed_reversal_auth(
            "civic.reversal.test.unknown-epoch",
            99,
            TESTNET_1_NETWORK_ID,
            TESTNET_1_CHAIN_ID,
        );
        assert_eq!(
            apply_civic_settlement_reversal(
                &mut ledger_unknown,
                &unknown_payload,
                Some(&auth_unknown),
                &civic_ctx(3),
            )
            .unwrap_err(),
            AssetError::StatefulInvalid
        );

        let mut second_reversal_payload = reversal_payload.clone();
        second_reversal_payload.reversal_id = "civic.reversal.test.002".into();
        second_reversal_payload.corrected_settlement_contributions = vec![
            SettlementContribution {
                epoch_pseudonym: "ver.epo.pseudonym.alpha".into(),
                delta_r_minor: 200_000,
            },
            SettlementContribution {
                epoch_pseudonym: "ver.epo.pseudonym.beta".into(),
                delta_r_minor: 400_000,
            },
        ];
        let auth2 = signed_reversal_auth(
            "civic.reversal.test.002",
            1,
            TESTNET_1_NETWORK_ID,
            TESTNET_1_CHAIN_ID,
        );
        apply_civic_settlement_reversal(
            &mut ledger_a,
            &second_reversal_payload,
            Some(&auth2),
            &civic_ctx(4),
        )
        .unwrap();
        assert_eq!(ledger_a.supply(NativeAssetId::SkyReyCoin).burned, 200_000);
        ledger_a.reconcile_all().unwrap();

        let supply_after = ledger_a.supply(NativeAssetId::SkyReyCoin);
        let identity = MonetarySupplyIdentity {
            asset_id: NativeAssetId::SkyReyCoin,
            genesis_allocated: 0,
            issued_post_genesis: supply_after.issued,
            burned: supply_after.burned,
            circulating: supply_after.circulating,
            locked: supply_after.locked,
            escrowed: 0,
            fee_reserved: 0,
        };
        assert!(identity.reconciles());
        assert_eq!(
            supply_before.issued - supply_after.burned,
            supply_after.circulating + supply_after.locked
        );

        let mut ledger_b = NativeAssetLedger::with_skyrey();
        let _ = apply_testnet_v3_emit(
            &mut ledger_b,
            &anchor_ctx,
            SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
            &original_contributions,
            &mappings,
            2,
        );
        apply_civic_settlement_reversal(
            &mut ledger_b,
            &reversal_payload,
            Some(&auth),
            &civic_ctx(3),
        )
        .unwrap();
        apply_civic_settlement_reversal(
            &mut ledger_b,
            &second_reversal_payload,
            Some(&auth2),
            &civic_ctx(4),
        )
        .unwrap();
        ledger_b.reconcile_all().unwrap();
        assert_eq!(ledger_root(&ledger_a), ledger_root(&ledger_b));
        assert_ne!(root_before, ledger_root(&ledger_a));
    }

    #[test]
    fn i1_native_assets_has_no_civic_measures_dependency() {
        let manifest = include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/Cargo.toml"));
        assert!(
            !manifest.contains("civic-integrity")
                && !manifest.contains("civic_integrity")
                && !manifest.contains("measures"),
            "native-assets must not depend on civic measures (CIP I1)"
        );
    }
}
