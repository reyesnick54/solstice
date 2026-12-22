//! SkyRey civic EvidenceAnchor authority and replay guards (Wave 4 F1 + Wave 5).

use sunrey_consensus::{development_secret, ExecutionConsensusAdapter};
use sunrey_crypto::DevEd25519Sha256Suite;
use sunrey_execution::{
    apply_transaction, labeled_development_secret, require_civic_evidence_anchor_signer,
    ExecutionContext,
};
use sunrey_protocol::{
    encode_evidence_anchor_payload, EvidenceAnchorPayload, SignedTransaction, TransactionFamily,
    UnsignedTransaction, SCHEMA_VERSION, SRCB_CODEC_ID, TESTNET_1_CHAIN_ID, TESTNET_1_NETWORK_ID,
};
mod skyrey_harness;

use skyrey_harness::testnet_genesis;

fn evidence_anchor_tx(
    adapter: &ExecutionConsensusAdapter,
    signer_label: &str,
    vault_hash: &str,
    idempotency_key: &str,
    nonce: u64,
) -> SignedTransaction {
    let payload = encode_evidence_anchor_payload(&EvidenceAnchorPayload {
        vault_record_hash: vault_hash.to_string(),
        schema_id: "cip.claim_proposal_batch.v1".to_string(),
        purpose: format!("cip.claim_proposal.batch.anchor:{idempotency_key}"),
    });
    let secret = if signer_label == "civic.evidence.anchor.authority" {
        labeled_development_secret(signer_label)
    } else {
        development_secret(signer_label)
    };
    adapter
        .sign_dev_tx(
            UnsignedTransaction {
                network_id: TESTNET_1_NETWORK_ID.into(),
                chain_id: TESTNET_1_CHAIN_ID.into(),
                codec_id: SRCB_CODEC_ID.to_string(),
                schema_version: SCHEMA_VERSION,
                family: TransactionFamily::EvidenceAnchor,
                nonce,
                idempotency_key: idempotency_key.into(),
                payload,
            },
            &secret,
        )
        .unwrap()
}

#[test]
fn skyrey_anchor_without_registered_authority_rejected() {
    let genesis = testnet_genesis();
    let adapter = ExecutionConsensusAdapter::development(genesis.clone());
    let vault_hash = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    let tx = evidence_anchor_tx(&adapter, "unregistered.signer", vault_hash, "f1-unauth", 0);
    assert!(adapter.validate_tx(&tx, &adapter.view).is_err());
    assert_eq!(
        require_civic_evidence_anchor_signer(&adapter.view, &tx),
        Err(sunrey_protocol::RejectReason::UnauthorizedIssuance),
    );
}

#[test]
fn skyrey_registered_evidence_anchor_authority_applies() {
    let genesis = testnet_genesis();
    let adapter = ExecutionConsensusAdapter::development(genesis.clone());
    let suite = DevEd25519Sha256Suite;
    let vault_hash = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    let tx =
        evidence_anchor_tx(&adapter, "civic.evidence.anchor.authority", vault_hash, "f1-auth", 0);
    adapter.validate_tx(&tx, &adapter.view).expect("registered authority validates");
    let mut view = adapter.view.clone();
    ExecutionConsensusAdapter::apply_one(&genesis, &suite, &mut view, tx, 1)
        .expect("anchor applies");
}

#[test]
fn skyrey_duplicate_evidence_anchor_rejected() {
    let genesis = testnet_genesis();
    let adapter = ExecutionConsensusAdapter::development(genesis.clone());
    let suite = DevEd25519Sha256Suite;
    let mut view = adapter.view.clone();
    let vault_hash = "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc";
    let tx1 =
        evidence_anchor_tx(&adapter, "civic.evidence.anchor.authority", vault_hash, "f1-dup-1", 0);
    ExecutionConsensusAdapter::apply_one(&genesis, &suite, &mut view, tx1, 1)
        .expect("first anchor");
    let tx2 =
        evidence_anchor_tx(&adapter, "civic.evidence.anchor.authority", vault_hash, "f1-dup-2", 1);
    let exec = ExecutionContext {
        height: 2,
        network_id: &genesis.network_id,
        chain_id: &genesis.chain_id,
        environment: &genesis.environment,
        production_network_enabled: genesis.production_network_enabled,
        authorization: None,
    };
    let err = apply_transaction(&mut view, &tx2, &exec).unwrap_err();
    assert_eq!(err, sunrey_protocol::RejectReason::StatefulInvalid);
}
