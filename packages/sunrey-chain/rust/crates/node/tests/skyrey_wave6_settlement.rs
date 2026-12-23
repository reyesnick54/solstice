//! P6.9 — four-validator testnet anchors settlement (registered authority) and EMIT_EPOCH v2 pays.

mod skyrey_harness;

use skyrey_harness::{
    build_epoch_bundle, min_anchor_height, wait_until_height, DeterministicSeed, TestnetCluster,
};
use sunrey_native_assets::{NativeAssetId, SKYREY_SETTLEMENT_AUTHORITY_DEV_LABEL};

#[test]
fn skyrey_wave6_settlement_anchor_and_emit_epoch_pays() {
    let params = skyrey_harness::testnet_wise_v3_params();
    let mut cluster = TestnetCluster::open_ephemeral();
    let mut seed = DeterministicSeed::new(0x77446);
    let epoch = 1u64;
    wait_until_height(&mut cluster, min_anchor_height(epoch));
    let (anchor, emit) = build_epoch_bundle(epoch, &mut seed, &params);
    let supply_before = cluster.ledger("val_a").supply(NativeAssetId::SkyReyCoin).issued;
    cluster.sign_and_push_all(
        SKYREY_SETTLEMENT_AUTHORITY_DEV_LABEL,
        anchor.encode(),
        "w6-settle-anc",
    );
    cluster.drive_one_block(512);
    cluster.drive_one_block(512);
    cluster.sign_and_push_all("relayer", emit.encode(), "w6-settle-emit");
    cluster.drive_one_block(512);
    cluster.assert_uniform_roots();
    let ledger = cluster.ledger("val_a");
    ledger.reconcile_all().unwrap();
    let supply_after = ledger.supply(NativeAssetId::SkyReyCoin).issued;
    assert!(supply_after > supply_before);
    assert_eq!(ledger.skyrey_last_emitted_epoch, epoch);
}
