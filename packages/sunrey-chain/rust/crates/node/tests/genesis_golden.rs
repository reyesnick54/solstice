//! Golden state-root guard: local development genesis must stay byte-identical (SunRey/MoonRey only).

use sunrey_crypto::{schema_registry_hash, DevEd25519Sha256Suite, DEV_SUITE_ID};
use sunrey_execution::install_genesis_assets;
use sunrey_node::LocalNode;
use sunrey_protocol::local_dev_genesis;
use sunrey_state::ChainView;

fn temp_dir(label: &str) -> std::path::PathBuf {
    let nanos =
        std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
    let path = std::env::temp_dir().join(format!("sunrey-golden-{label}-{nanos}"));
    std::fs::create_dir_all(&path).unwrap();
    path
}

#[test]
fn local_dev_genesis_app_hash_golden() {
    const GOLDEN_LEDGER_SHA256: &str =
        "610d4306d35be6b8debbf474174f037a1a7d650e37f1992412d9b9b28288cda5";
    use sha2::{Digest, Sha256};
    let suite = DevEd25519Sha256Suite;
    let genesis =
        local_dev_genesis(schema_registry_hash(&suite).to_vec(), DEV_SUITE_ID.to_string());
    let ledger_bytes = sunrey_native_assets::NativeAssetLedger::development().canonical_bytes();
    let ledger_sha = hex::encode(Sha256::digest(&ledger_bytes));
    assert_eq!(
        ledger_sha, GOLDEN_LEDGER_SHA256,
        "update SKYREY_WAVE1_PROTOCOL.md if this intentional — local_dev golden ledger changed"
    );
    let mut view = ChainView::default();
    install_genesis_assets(&mut view, &genesis);
    let hash = sunrey_protocol::hash_to_hex(&view.store.app_hash(&suite));
    let node = LocalNode::init(temp_dir("golden")).unwrap();
    assert_eq!(node.status().app_hash, hash);
}
