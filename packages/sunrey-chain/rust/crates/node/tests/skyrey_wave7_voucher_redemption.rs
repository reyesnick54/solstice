//! P7.6 — four-validator testnet blind voucher pool emit + redeem.

mod skyrey_harness;

use skyrey_harness::{min_anchor_height, wait_until_height, TestnetCluster};
use sunrey_native_assets::{
    blind_voucher_serial_digest_hex, blind_voucher_sentinel_root, blind_voucher_signature_hex,
    EmitEpochPayload, NativeAssetId, RedeemVoucherPayload, SettlementContribution,
    settlement_signer_seed_testnet, SkyReySettlementAnchorPayload, EMIT_EPOCH_TX_VERSION_V3,
    SKYREY_SETTLEMENT_AUTHORITY_DEV_LABEL, SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
    SKYREY_TESTNET_V3_CHALLENGE_WINDOW_BLOCKS,
};

#[test]
fn skyrey_wave7_blind_voucher_emit_and_redeem_four_validators() {
    let mut cluster = TestnetCluster::open_ephemeral();
    let epoch = 1u64;
    wait_until_height(&mut cluster, min_anchor_height(epoch));
    let emission_record_digest = [0x11; 32];
    let contributions = vec![SettlementContribution {
        epoch_pseudonym: "ver.w7.pseudonym.alpha".into(),
        delta_r_minor: 2_500_000,
    }];
    let anchor = SkyReySettlementAnchorPayload {
        settlement_epoch: epoch,
        settlement_id: "civic.settlement.w7.1".into(),
        recorded_at_utc: "2026-12-23T10:00:00.000Z".into(),
        emission_record_digest,
        parameter_set_version: SKYREY_TESTNET_PARAMETER_SET_VERSION_V3.to_string(),
        contributions: contributions.clone(),
        mappings: vec![],
    };
    cluster.sign_and_push_all(
        SKYREY_SETTLEMENT_AUTHORITY_DEV_LABEL,
        anchor.encode(),
        "w7-voucher-anc",
    );
    cluster.drive_one_block(512);
    cluster.drive_one_block(512);
    let ledger0 = cluster.ledger("val_a");
    let anchored = ledger0.skyrey_settlements.get(&epoch).unwrap();
    let params =
        sunrey_native_assets::wise_parameter_set(SKYREY_TESTNET_PARAMETER_SET_VERSION_V3, epoch)
            .unwrap();
    let total_quantity =
        sunrey_native_assets::wise_emission_total(anchored.w_q32, &params).unwrap();
    let manifest_digest = [0x42; 32];
    let emit = EmitEpochPayload {
        version: EMIT_EPOCH_TX_VERSION_V3,
        asset_id: NativeAssetId::SkyReyCoin,
        epoch,
        settlement_root_digest: Some(anchored.settlement_root_digest),
        voucher_issuance_manifest_digest: Some(manifest_digest),
        emission_record_digest,
        total_quantity,
        distribution_root: blind_voucher_sentinel_root(),
        distribution: vec![],
        contributions: contributions.clone(),
        parameter_set_version: SKYREY_TESTNET_PARAMETER_SET_VERSION_V3.to_string(),
    };
    cluster.sign_and_push_all("relayer", emit.encode(), "w7-voucher-emit");
    cluster.drive_one_block(512);
    cluster.assert_uniform_roots();
    let mut ledger = cluster.ledger("val_a");
    assert_eq!(
        ledger.skyrey_last_emitted_epoch, epoch,
        "EMIT_EPOCH v3 should commit on testnet"
    );
    let pool = ledger.skyrey_voucher_pool(epoch).expect("voucher pool");
    assert_eq!(pool.total_funded, total_quantity);
    let settlement_hex = hex::encode(anchored.settlement_root_digest);
    let epoch_id = format!("epoch.w7.{epoch}");
    let holder_blinding = settlement_signer_seed_testnet();
    let serial_hex = blind_voucher_serial_digest_hex(&epoch_id, &holder_blinding);
    let mut serial_digest = [0u8; 32];
    serial_digest.copy_from_slice(&hex::decode(&serial_hex).unwrap());
    let seed = settlement_signer_seed_testnet();
    let signature_hex = blind_voucher_signature_hex(
        total_quantity,
        &settlement_hex,
        &serial_hex,
        &seed,
    )
    .unwrap();
    let redeem = RedeemVoucherPayload {
        version: 1,
        epoch,
        denomination_minor: total_quantity,
        serial_digest,
        signature_hex,
        recipient: "tn1_wallet_holder_w7".into(),
    };
    cluster.sign_and_push_all("relayer", redeem.encode(), "w7-voucher-redeem");
    cluster.drive_one_block(512);
    cluster.assert_uniform_roots();
    ledger = cluster.ledger("val_a");
    let pool_mid = ledger.skyrey_voucher_pool(epoch).unwrap();
    assert_eq!(
        pool_mid.spent_serial_digests.len(),
        1,
        "RedeemVoucher should commit on testnet"
    );
    let holding = ledger.holding("tn1_wallet_holder_w7", NativeAssetId::SkyReyCoin);
    assert_eq!(holding.available, total_quantity);
    let pool_after = ledger.skyrey_voucher_pool(epoch).unwrap();
    assert_eq!(pool_after.remaining, 0);
    let expiry_probe = cluster.height() + SKYREY_TESTNET_V3_CHALLENGE_WINDOW_BLOCKS + 2;
    wait_until_height(&mut cluster, expiry_probe);
}