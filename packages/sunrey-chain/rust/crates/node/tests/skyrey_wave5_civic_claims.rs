//! Wave 5 civic claim anchoring (EvidenceAnchor + registered authority).

mod skyrey_harness;

use skyrey_harness::testnet_genesis;
use sunrey_consensus::{development_secret, ExecutionConsensusAdapter};
use sunrey_crypto::DevEd25519Sha256Suite;
use sunrey_execution::{install_genesis_assets, TESTNET_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_KEY_ID};
use sunrey_protocol::{
    encode_evidence_anchor_payload, EvidenceAnchorPayload, TransactionFamily, UnsignedTransaction,
    SCHEMA_VERSION, SRCB_CODEC_ID, TESTNET_1_CHAIN_ID, TESTNET_1_NETWORK_ID,
};
use sunrey_state::{ChainView, ObjectStore, NS_EVIDENCE};

#[test]
fn skyrey_wave5_civic_evidence_anchor_with_registered_authority_key() {
    let genesis = testnet_genesis();
    let mut view = ChainView::default();
    install_genesis_assets(&mut view, &genesis);
    let adapter = ExecutionConsensusAdapter::development(genesis.clone());
    let vault_hash = "eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee";
    let unsigned = UnsignedTransaction {
        network_id: TESTNET_1_NETWORK_ID.to_string(),
        chain_id: TESTNET_1_CHAIN_ID.to_string(),
        codec_id: SRCB_CODEC_ID.to_string(),
        schema_version: SCHEMA_VERSION,
        family: TransactionFamily::EvidenceAnchor,
        nonce: 0,
        idempotency_key: "wave5-civic-claim-anchor".into(),
        payload: encode_evidence_anchor_payload(&EvidenceAnchorPayload {
            vault_record_hash: vault_hash.to_string(),
            schema_id: "sunrey.civic_integrity.evidence_batch.v1".to_string(),
            purpose: "cip.evidence.batch.anchor:civic.batch.wave5-claim-engine".to_string(),
        }),
    };
    let secret =
        development_secret(sunrey_native_assets::CIVIC_EVIDENCE_ANCHOR_AUTHORITY_DEV_LABEL);
    let mut tx = adapter.sign_dev_tx(unsigned, &secret).unwrap();
    tx.auth[0].key_id = TESTNET_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_KEY_ID.to_string();
    let suite = DevEd25519Sha256Suite;
    ExecutionConsensusAdapter::apply_one(&genesis, &suite, &mut view, tx, 4)
        .expect("registered testnet civic anchor authority may anchor evidence");
    let key = ObjectStore::namespaced(NS_EVIDENCE, vault_hash.as_bytes());
    assert!(view.store.contains(&key));
}
