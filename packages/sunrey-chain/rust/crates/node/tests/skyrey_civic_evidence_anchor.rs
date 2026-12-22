//! SkyRey civic EvidenceAnchor authority guards for claim proposal batches (Wave 5).

mod skyrey_harness;

use skyrey_harness::testnet_genesis;
use sunrey_consensus::{development_secret, ExecutionConsensusAdapter};
use sunrey_crypto::DevEd25519Sha256Suite;
use sunrey_execution::{
    apply_transaction, install_genesis_assets, TESTNET_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_KEY_ID,
};
use sunrey_native_assets::CIVIC_EVIDENCE_ANCHOR_AUTHORITY_DEV_LABEL;
use sunrey_protocol::{
    encode_evidence_anchor_payload, EvidenceAnchorPayload, SignedTransaction, TransactionFamily,
    UnsignedTransaction, SCHEMA_VERSION, SRCB_CODEC_ID, TESTNET_1_CHAIN_ID, TESTNET_1_NETWORK_ID,
};
use sunrey_state::{ChainView, ObjectStore, NS_EVIDENCE};

fn claim_batch_anchor_tx(
    adapter: &ExecutionConsensusAdapter,
    vault_hash: &str,
    idempotency_key: &str,
    nonce: u64,
    signer_label: &str,
) -> SignedTransaction {
    let unsigned = UnsignedTransaction {
        network_id: TESTNET_1_NETWORK_ID.to_string(),
        chain_id: TESTNET_1_CHAIN_ID.to_string(),
        codec_id: SRCB_CODEC_ID.to_string(),
        schema_version: SCHEMA_VERSION,
        family: TransactionFamily::EvidenceAnchor,
        nonce,
        idempotency_key: idempotency_key.into(),
        payload: encode_evidence_anchor_payload(&EvidenceAnchorPayload {
            vault_record_hash: vault_hash.to_string(),
            schema_id: "cip.claim_proposal_batch.v1".to_string(),
            purpose: format!("cip.claim_proposal.batch.anchor:{idempotency_key}"),
        }),
    };
    let secret = development_secret(signer_label);
    let mut tx = adapter.sign_dev_tx(unsigned, &secret).unwrap();
    // The label is decorative: authority is bound to the signer's public key.
    tx.auth[0].key_id = TESTNET_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_KEY_ID.to_string();
    tx
}

#[test]
fn civic_evidence_anchor_spoofed_key_id_rejected() {
    let genesis = testnet_genesis();
    let mut view = ChainView::default();
    install_genesis_assets(&mut view, &genesis);
    let adapter = ExecutionConsensusAdapter::development(genesis.clone());
    let vault_hash = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    let tx = claim_batch_anchor_tx(&adapter, vault_hash, "f1-unauth", 0, "val_a");
    let err = apply_transaction(
        &mut view,
        &tx,
        &sunrey_execution::ExecutionContext {
            height: 1,
            network_id: &genesis.network_id,
            chain_id: &genesis.chain_id,
            environment: &genesis.environment,
            production_network_enabled: genesis.production_network_enabled,
            authorization: None,
        },
    )
    .unwrap_err();
    assert_eq!(err, sunrey_protocol::RejectReason::GovernanceRejected);
}

#[test]
fn skyrey_registered_evidence_anchor_authority_applies() {
    let genesis = testnet_genesis();
    let mut view = ChainView::default();
    install_genesis_assets(&mut view, &genesis);
    let adapter = ExecutionConsensusAdapter::development(genesis.clone());
    let suite = DevEd25519Sha256Suite;
    let vault_hash = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    let tx = claim_batch_anchor_tx(
        &adapter,
        vault_hash,
        "f1-auth",
        0,
        CIVIC_EVIDENCE_ANCHOR_AUTHORITY_DEV_LABEL,
    );
    adapter.validate_tx(&tx, &adapter.view).expect("registered authority validates");
    ExecutionConsensusAdapter::apply_one(&genesis, &suite, &mut view, tx, 1)
        .expect("anchor applies");
    let key = ObjectStore::namespaced(NS_EVIDENCE, vault_hash.as_bytes());
    assert!(view.store.contains(&key));
}

#[test]
fn skyrey_duplicate_evidence_anchor_rejected() {
    let genesis = testnet_genesis();
    let mut view = ChainView::default();
    install_genesis_assets(&mut view, &genesis);
    let adapter = ExecutionConsensusAdapter::development(genesis.clone());
    let suite = DevEd25519Sha256Suite;
    let vault_hash = "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc";
    let tx1 = claim_batch_anchor_tx(
        &adapter,
        vault_hash,
        "f1-dup-1",
        0,
        CIVIC_EVIDENCE_ANCHOR_AUTHORITY_DEV_LABEL,
    );
    ExecutionConsensusAdapter::apply_one(&genesis, &suite, &mut view, tx1, 1)
        .expect("first anchor");
    let tx2 = claim_batch_anchor_tx(
        &adapter,
        vault_hash,
        "f1-dup-2",
        1,
        CIVIC_EVIDENCE_ANCHOR_AUTHORITY_DEV_LABEL,
    );
    let err = apply_transaction(
        &mut view,
        &tx2,
        &sunrey_execution::ExecutionContext {
            height: 2,
            network_id: &genesis.network_id,
            chain_id: &genesis.chain_id,
            environment: &genesis.environment,
            production_network_enabled: genesis.production_network_enabled,
            authorization: None,
        },
    )
    .unwrap_err();
    assert_eq!(err, sunrey_protocol::RejectReason::StatefulInvalid);
}
