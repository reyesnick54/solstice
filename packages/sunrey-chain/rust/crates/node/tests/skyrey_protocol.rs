//! S4 — SkyRey Wave 2 four-validator testnet qualification (testnet.v3).

mod skyrey_harness;

use skyrey_harness::{
    build_epoch_bundle, encode_reversal_tx, expect_rejected_all, min_anchor_height,
    reversal_payload_v3, signed_reversal_auth, testnet_genesis, testnet_wise_v3_params,
    wait_until_height, DeterministicSeed, TestnetCluster,
};
use sunrey_consensus::ConsensusAdapter;
use sunrey_crypto::development_fixture_secret;
use sunrey_execution::TESTNET_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_KEY_ID;
use sunrey_execution::{encode_issue_bytes, load_assets};
use sunrey_native_assets::SKYREY_SETTLEMENT_AUTHORITY_DEV_LABEL;
use sunrey_native_assets::{
    distribution_merkle_root, DistributionEntry, EmitEpochPayload, IssuanceAuthorization,
    NativeAssetId, NativeAssetOp, NativeAssetPayload, DEVELOPMENT_FAUCET_POLICY, DEV_FAUCET_ISSUER,
    EMIT_EPOCH_TX_VERSION, SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION,
    SKYREY_TESTNET_PARAMETER_SET_VERSION, SKYREY_TESTNET_V3_CHALLENGE_WINDOW_BLOCKS,
};
use sunrey_protocol::{encode_evidence_anchor_payload, EvidenceAnchorPayload};
use sunrey_protocol::{TESTNET_1_CHAIN_ID, TESTNET_1_NETWORK_ID};

#[test]
fn skyrey_anchor_emit_apply_one_smoke() {
    use sunrey_consensus::{development_secret, ExecutionConsensusAdapter};
    use sunrey_crypto::DevEd25519Sha256Suite;
    use sunrey_execution::install_genesis_assets;
    use sunrey_state::ChainView;

    let genesis = testnet_genesis();
    let params = testnet_wise_v3_params();
    let mut seed = DeterministicSeed::new(1);
    let (anchor, emit) = build_epoch_bundle(1, &mut seed, &params);
    let mut view = ChainView::default();
    install_genesis_assets(&mut view, &genesis);
    let adapter = ExecutionConsensusAdapter::development(genesis.clone());
    let anchor_tx = adapter
        .sign_dev_tx(
            sunrey_protocol::UnsignedTransaction {
                network_id: TESTNET_1_NETWORK_ID.into(),
                chain_id: TESTNET_1_CHAIN_ID.into(),
                codec_id: sunrey_protocol::SRCB_CODEC_ID.into(),
                schema_version: sunrey_protocol::SCHEMA_VERSION,
                family: sunrey_protocol::TransactionFamily::NativeAsset,
                nonce: 0,
                idempotency_key: "smoke-a".into(),
                payload: anchor.encode(),
            },
            &development_secret(SKYREY_SETTLEMENT_AUTHORITY_DEV_LABEL),
        )
        .unwrap();
    let suite = DevEd25519Sha256Suite;
    ExecutionConsensusAdapter::apply_one(&genesis, &suite, &mut view, anchor_tx, 7)
        .expect("anchor apply_one");
    let emit_tx = adapter
        .sign_dev_tx(
            sunrey_protocol::UnsignedTransaction {
                network_id: TESTNET_1_NETWORK_ID.into(),
                chain_id: TESTNET_1_CHAIN_ID.into(),
                codec_id: sunrey_protocol::SRCB_CODEC_ID.into(),
                schema_version: sunrey_protocol::SCHEMA_VERSION,
                family: sunrey_protocol::TransactionFamily::NativeAsset,
                nonce: 0,
                idempotency_key: "smoke-e".into(),
                payload: emit.encode(),
            },
            &development_secret("smoke"),
        )
        .unwrap();
    ExecutionConsensusAdapter::apply_one(&genesis, &suite, &mut view, emit_tx, 8)
        .expect("emit apply_one");
    let ledger = load_assets(&view).unwrap();
    assert_eq!(ledger.skyrey_last_emitted_epoch, 1);
}

#[test]
fn skyrey_four_validator_testnet_v3_qualification() {
    let params = testnet_wise_v3_params();
    let mut cluster = TestnetCluster::open_ephemeral();
    let mut seed = DeterministicSeed::new(0x5a4b459);

    for epoch in 1..=12u64 {
        wait_until_height(&mut cluster, min_anchor_height(epoch));
        let (anchor, emit) = build_epoch_bundle(epoch, &mut seed, &params);
        cluster.sign_and_push_all(
            SKYREY_SETTLEMENT_AUTHORITY_DEV_LABEL,
            anchor.encode(),
            &format!("anc-{epoch}"),
        );
        assert!(cluster.drive_one_block(512), "anchor block must commit");
        cluster.assert_uniform_roots();

        cluster.drive_one_block(512);
        cluster.sign_and_push_all(
            "emit.relayer.unrelated",
            emit.encode(),
            &format!("emit-{epoch}"),
        );
        assert!(cluster.drive_one_block(512), "emit block must commit");
        cluster.assert_uniform_roots();

        let ledger = cluster.ledger("val_a");
        assert!(
            ledger.skyrey_settlements.contains_key(&epoch),
            "epoch {epoch} settlement missing at height {}",
            cluster.height()
        );
        ledger.reconcile_all().unwrap();
        let report = ledger.skyrey_epoch_supply_reports();
        assert_eq!(report.len(), epoch as usize);
        let supply = ledger.supply(NativeAssetId::SkyReyCoin);
        assert_eq!(
            supply.issued,
            ledger.skyrey_epoch_issuances.values().map(|i| i.total_quantity).sum::<u128>()
        );
    }

    let anchored = cluster.ledger("val_a").skyrey_settlements.get(&2).unwrap().clone();
    let mut corrected = anchored.contributions.clone();
    corrected[0].delta_r_minor = corrected[0].delta_r_minor.saturating_sub(1);
    let reversal_id = "rev-s4-epoch-2";
    let reversal1 = reversal_payload_v3(2, corrected, reversal_id);
    let rev_bytes = encode_reversal_tx(&reversal1, Some(&signed_reversal_auth(reversal_id, 2)));
    cluster.sign_and_push_all("civic.reversal", rev_bytes, "rev-s4-1");
    cluster.drive_one_block(512);

    let hold_release = cluster.height() + SKYREY_TESTNET_V3_CHALLENGE_WINDOW_BLOCKS + 2;
    wait_until_height(&mut cluster, hold_release);
    let ledger = cluster.ledger("val_a");
    assert!(ledger.supply(NativeAssetId::SkyReyCoin).circulating > 0);

    let xfer = NativeAssetPayload::transfer(
        "tn1_s4_addr_1_00000",
        "tn1_s4_addr_1_00001",
        sunrey_native_assets::AssetQuantity::new(NativeAssetId::SkyReyCoin, 1).unwrap(),
    );
    cluster.sign_and_push_all("tn1_s4_addr_1_00000", xfer.encode(), "xfer-released");
    cluster.drive_one_block(512);
    cluster.assert_uniform_roots();

    let burn = NativeAssetPayload {
        version: 1,
        op: NativeAssetOp::Burn,
        actor_id: "tn1_s4_addr_3_00000".to_string(),
        asset_id: NativeAssetId::SkyReyCoin,
        quantity: 1,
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
    cluster.sign_and_push_all("tn1_s4_addr_3_00000", burn.encode(), "burn-holder");
    cluster.drive_one_block(512);
    cluster.assert_uniform_roots();

    let ledger = cluster.ledger("val_a");
    ledger.reconcile_all().unwrap();
    for report in ledger.skyrey_epoch_supply_reports() {
        let epoch = report.epoch;
        let agg = ledger.skyrey_epoch_aggregates.get(&epoch).cloned().unwrap_or_default();
        let issuance = &ledger.skyrey_epoch_issuances[&epoch];
        assert_eq!(report.emitted, issuance.total_quantity.to_string());
        assert_eq!(report.burned_holder, agg.burned_holder.to_string());
    }
}

#[test]
fn skyrey_known_attacks_rejected_uniformly() {
    let mut cluster = TestnetCluster::open_ephemeral();
    let params = testnet_wise_v3_params();
    let mut seed = DeterministicSeed::new(7);
    wait_until_height(&mut cluster, min_anchor_height(1));
    let (anchor, mut emit) = build_epoch_bundle(1, &mut seed, &params);
    cluster.sign_and_push_all(SKYREY_SETTLEMENT_AUTHORITY_DEV_LABEL, anchor.encode(), "anc-base");
    cluster.drive_one_block(512);
    cluster.drive_one_block(512);
    cluster.sign_and_push_all("relayer", emit.encode(), "emit-base");
    cluster.drive_one_block(512);

    let dev_v2_arbitrary = EmitEpochPayload {
        version: EMIT_EPOCH_TX_VERSION,
        asset_id: NativeAssetId::SkyReyCoin,
        epoch: 2,
        settlement_root_digest: None,
        voucher_issuance_manifest_digest: None,
        emission_record_digest: [0xaa; 32],
        total_quantity: 999,
        distribution_root: distribution_merkle_root(&[DistributionEntry {
            recipient: "x".into(),
            quantity: 999,
        }])
        .unwrap(),
        distribution: vec![DistributionEntry { recipient: "x".into(), quantity: 999 }],
        contributions: Vec::new(),
        parameter_set_version: SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION.to_string(),
    };
    let tx = cluster.sign_native("attacker", dev_v2_arbitrary.encode(), "atk-dev-v2");
    expect_rejected_all(&mut cluster, tx);

    let mut bad_anchor = anchor.clone();
    bad_anchor.settlement_epoch = 3;
    bad_anchor.contributions[0].delta_r_minor =
        bad_anchor.contributions[0].delta_r_minor.saturating_add(1);
    let tx = cluster.sign_native("atk", bad_anchor.encode(), "atk-tamper-anchor");
    expect_rejected_all(&mut cluster, tx);

    let early_anchor = build_epoch_bundle(3, &mut DeterministicSeed::new(8), &params).0;
    wait_until_height(&mut cluster, 2);
    let tx = cluster.sign_native("atk", early_anchor.encode(), "atk-early-epoch");
    expect_rejected_all(&mut cluster, tx);

    let mut early_emit = emit.clone();
    early_emit.epoch = 2;
    let tx = cluster.sign_native("atk", early_emit.encode(), "atk-early-emit");
    expect_rejected_all(&mut cluster, tx);

    emit.total_quantity = emit.total_quantity.saturating_add(1);
    let tx = cluster.sign_native("atk", emit.encode(), "atk-over-cap");
    expect_rejected_all(&mut cluster, tx);

    let secret = development_fixture_secret();
    let faucet_payload = NativeAssetPayload {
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
        authorization_id: "faucet-skyrey".into(),
        issuance_policy: DEVELOPMENT_FAUCET_POLICY.to_string(),
        proof_reference: String::new(),
        economic_unit_label: String::new(),
    };
    let auth = IssuanceAuthorization {
        authorization_id: "faucet-skyrey".into(),
        asset_id: NativeAssetId::SkyReyCoin,
        recipient: "alice".into(),
        quantity: 10,
        issuance_policy: DEVELOPMENT_FAUCET_POLICY.to_string(),
        proof_reference: String::new(),
        governance_policy_reference: "gov".into(),
        expiration_height: 10_000,
        issuer: DEV_FAUCET_ISSUER.to_string(),
        suite_id: String::new(),
        algorithm_id: String::new(),
        public_key: vec![],
        signature: vec![],
        network_id: TESTNET_1_NETWORK_ID.into(),
        chain_id: TESTNET_1_CHAIN_ID.into(),
    };
    let bytes = encode_issue_bytes(&faucet_payload, auth, &secret).unwrap();
    let tx = cluster.sign_native("faucet", bytes, "atk-faucet");
    expect_rejected_all(&mut cluster, tx);

    let anchored = cluster.ledger("val_a").skyrey_settlements.get(&1).unwrap().clone();
    let mut corrected = anchored.contributions.clone();
    corrected[0].delta_r_minor = corrected[0].delta_r_minor.saturating_sub(1);
    let reversal_id = "rev-bad-issuer";
    let bad_rev = reversal_payload_v3(1, corrected, reversal_id);
    let mut bad_auth = signed_reversal_auth(reversal_id, 1);
    bad_auth.issuer = "not.authorized".into();
    let tx = cluster.sign_native(
        "atk",
        encode_reversal_tx(&bad_rev, Some(&bad_auth)),
        "atk-bad-reversal",
    );
    expect_rejected_all(&mut cluster, tx);
}

#[test]
fn skyrey_deterministic_blocks_match_across_runs() {
    let run = || {
        let mut cluster = TestnetCluster::open_ephemeral();
        let params = testnet_wise_v3_params();
        let mut seed = DeterministicSeed::new(42);
        for epoch in 1..=4u64 {
            wait_until_height(&mut cluster, min_anchor_height(epoch));
            let (anchor, emit) = build_epoch_bundle(epoch, &mut seed, &params);
            cluster.sign_and_push_all(
                SKYREY_SETTLEMENT_AUTHORITY_DEV_LABEL,
                anchor.encode(),
                &format!("a-{epoch}"),
            );
            cluster.drive_one_block(512);
            cluster.drive_one_block(512);
            cluster.sign_and_push_all("rel", emit.encode(), &format!("e-{epoch}"));
            cluster.drive_one_block(512);
        }
        (cluster.nodes["val_a"].app.state_commitment(), cluster.ledger("val_a").canonical_bytes())
    };
    let (root_a, ledger_a) = run();
    let (root_b, ledger_b) = run();
    assert_eq!(root_a, root_b);
    assert_eq!(ledger_a, ledger_b);
}

#[test]
fn skyrey_testnet_v2_history_replay_parameter_set_still_valid() {
    use sunrey_native_assets::apply_emit_epoch;
    use sunrey_native_assets::apply_skyrey_settlement_anchor;
    use sunrey_native_assets::{ApplyContext, AssetCrypto, AssetError, CryptoPolicy};

    struct TestCrypto;
    impl AssetCrypto for TestCrypto {
        fn suite_id(&self) -> &str {
            "TEST_SUITE"
        }
        fn algorithm_id(&self) -> &str {
            "TEST_ALG"
        }
        fn verify(&self, pk: &[u8], msg: &[u8], sig: &[u8]) -> Result<(), AssetError> {
            if pk == sig && !msg.is_empty() {
                Ok(())
            } else {
                Err(AssetError::InvalidSignature)
            }
        }
    }

    let crypto = TestCrypto;
    let policy = CryptoPolicy::development_classical("TEST_SUITE", "TEST_ALG");
    let ctx = |h| ApplyContext {
        height: h,
        network_id: TESTNET_1_NETWORK_ID,
        chain_id: TESTNET_1_CHAIN_ID,
        environment: "simulation",
        production_network_enabled: false,
        protocol_version: 1,
        crypto: &crypto,
        crypto_policy: &policy,
        authorization: None,
    };
    let v2_params =
        sunrey_native_assets::wise_parameter_set(SKYREY_TESTNET_PARAMETER_SET_VERSION, 1).unwrap();
    let mut seed = DeterministicSeed::new(1);
    let (anchor, emit) = build_epoch_bundle(1, &mut seed, &v2_params);
    let mut ledger = sunrey_native_assets::NativeAssetLedger::for_network(TESTNET_1_NETWORK_ID);
    let authority =
        hex::decode(sunrey_native_assets::TESTNET_SKYREY_SETTLEMENT_AUTHORITY_PUBLIC_KEY_HEX)
            .unwrap();
    apply_skyrey_settlement_anchor(&mut ledger, &anchor, &ctx(100), &[authority.as_slice()])
        .unwrap();
    apply_emit_epoch(&mut ledger, &emit, &ctx(101)).unwrap();
    ledger.reconcile_all().unwrap();
}

#[test]
fn skyrey_wave3_preconditions_hold_blocks_exchange_lock() {
    use sunrey_native_assets::emit_epoch::skyrey_network_allows_development_parameter_sets;
    use sunrey_native_assets::{NativeAssetOp, NativeAssetPayload};

    assert!(skyrey_network_allows_development_parameter_sets("net_sunrey_local_dev"));
    assert!(!skyrey_network_allows_development_parameter_sets("net_sunrey_testnet_1"));

    let params = testnet_wise_v3_params();
    let mut cluster = TestnetCluster::open_ephemeral();
    let mut seed = DeterministicSeed::new(0x7733);
    wait_until_height(&mut cluster, min_anchor_height(1));
    let (anchor, emit) = build_epoch_bundle(1, &mut seed, &params);
    cluster.sign_and_push_all(SKYREY_SETTLEMENT_AUTHORITY_DEV_LABEL, anchor.encode(), "w3-anc");
    cluster.drive_one_block(512);
    cluster.drive_one_block(512);
    cluster.sign_and_push_all("relayer", emit.encode(), "w3-emit");
    cluster.drive_one_block(512);

    let held_recipient = emit.distribution.first().map(|d| d.recipient.as_str()).unwrap();
    let lock_before_release = NativeAssetPayload {
        version: 1,
        op: NativeAssetOp::Lock,
        actor_id: held_recipient.to_string(),
        asset_id: NativeAssetId::SkyReyCoin,
        quantity: 1,
        counterparty: String::new(),
        lock_id: "w3-exchange-lock-held".to_string(),
        lock_purpose: Some(sunrey_native_assets::LockPurpose::ExchangeOrder),
        expiration_height: Some(cluster.height() + 100),
        authorized_releaser: String::new(),
        authorization_id: String::new(),
        issuance_policy: String::new(),
        proof_reference: String::new(),
        economic_unit_label: String::new(),
    };
    let tx = cluster.sign_native(held_recipient, lock_before_release.encode(), "w3-lock-held");
    expect_rejected_all(&mut cluster, tx);

    let hold_release = cluster.height() + SKYREY_TESTNET_V3_CHALLENGE_WINDOW_BLOCKS + 2;
    wait_until_height(&mut cluster, hold_release);
    cluster.assert_uniform_roots();
    let ledger = cluster.ledger("val_a");
    ledger.reconcile_all().unwrap();
    assert!(ledger.supply(NativeAssetId::SkyReyCoin).circulating > 0);
}

#[test]
fn civic_evidence_anchor_key_id_spoof_rejected_uniformly() {
    let mut cluster = TestnetCluster::open_ephemeral();
    let vault_hash = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    let payload = encode_evidence_anchor_payload(&EvidenceAnchorPayload {
        vault_record_hash: vault_hash.to_string(),
        schema_id: "sunrey.civic_integrity.evidence_batch.v1".to_string(),
        purpose: "cip.evidence.batch.anchor:civic.batch.unauthorized".to_string(),
    });
    let tx = cluster.sign_evidence_anchor("relayer", payload, "evi-unauth");
    expect_rejected_all(&mut cluster, tx);

    // Copying the authority's key_id label onto a relayer-signed tx must not help.
    let spoof_payload = encode_evidence_anchor_payload(&EvidenceAnchorPayload {
        vault_record_hash: "abababababababababababababababababababababababababababababababab"
            .into(),
        schema_id: "sunrey.civic_integrity.evidence_batch.v1".to_string(),
        purpose: "cip.evidence.batch.anchor:civic.batch.spoofed-key-id".to_string(),
    });
    let mut spoof = cluster.sign_evidence_anchor("relayer", spoof_payload, "evi-spoof");
    spoof.auth[0].key_id = TESTNET_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_KEY_ID.to_string();
    expect_rejected_all(&mut cluster, spoof);

    let vault_ok = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    let payload_ok = encode_evidence_anchor_payload(&EvidenceAnchorPayload {
        vault_record_hash: vault_ok.to_string(),
        schema_id: "sunrey.civic_integrity.evidence_batch.v1".to_string(),
        purpose: "cip.evidence.batch.anchor:civic.batch.authorized-smoke".to_string(),
    });
    let tx = cluster.sign_evidence_anchor(
        sunrey_native_assets::CIVIC_EVIDENCE_ANCHOR_AUTHORITY_DEV_LABEL,
        payload_ok,
        "evi-ok",
    );
    cluster.push_all(tx);
    assert!(cluster.drive_one_block(512));
    cluster.assert_uniform_roots();
}

/// F1: a SkyRey settlement anchor signed by any key other than the
/// registered settlement authority is rejected by every validator.
#[test]
fn skyrey_anchor_without_registered_authority_rejected() {
    let mut cluster = TestnetCluster::open_ephemeral();
    let params = testnet_wise_v3_params();
    let mut seed = DeterministicSeed::new(0xf1);
    wait_until_height(&mut cluster, min_anchor_height(1));
    let (anchor, _emit) = build_epoch_bundle(1, &mut seed, &params);
    for label in ["relayer", "val_a", "settlement.authority"] {
        let tx = cluster.sign_native(label, anchor.encode(), &format!("f1-unreg-{label}"));
        expect_rejected_all(&mut cluster, tx);
    }
    assert!(cluster.ledger("val_a").skyrey_settlements.is_empty());
    cluster.sign_and_push_all(SKYREY_SETTLEMENT_AUTHORITY_DEV_LABEL, anchor.encode(), "f1-ok");
    assert!(cluster.drive_one_block(512));
    cluster.assert_uniform_roots();
    assert!(cluster.ledger("val_a").skyrey_settlements.contains_key(&1));
}

/// F1: a freshly generated key whose descriptor copies the authority's
/// label and claims to be the authority is still rejected.
#[test]
fn skyrey_anchor_with_self_generated_key_rejected() {
    let mut cluster = TestnetCluster::open_ephemeral();
    let params = testnet_wise_v3_params();
    let mut seed = DeterministicSeed::new(0xf2);
    wait_until_height(&mut cluster, min_anchor_height(1));
    let (anchor, _emit) = build_epoch_bundle(1, &mut seed, &params);
    let mut tx = cluster.sign_native("self-generated-attacker-key", anchor.encode(), "f1-self");
    tx.auth[0].key_id = sunrey_native_assets::SKYREY_SETTLEMENT_AUTHORITY_ISSUER.to_string();
    expect_rejected_all(&mut cluster, tx);
    assert!(cluster.ledger("val_a").skyrey_settlements.is_empty());
}

/// F1: re-submitting an already anchored settlement, even signed by the
/// registered authority under a fresh idempotency key, is rejected.
#[test]
fn skyrey_anchor_replayed_authorization_rejected() {
    let mut cluster = TestnetCluster::open_ephemeral();
    let params = testnet_wise_v3_params();
    let mut seed = DeterministicSeed::new(0xf3);
    wait_until_height(&mut cluster, min_anchor_height(1));
    let (anchor, _emit) = build_epoch_bundle(1, &mut seed, &params);
    cluster.sign_and_push_all(SKYREY_SETTLEMENT_AUTHORITY_DEV_LABEL, anchor.encode(), "f1-first");
    assert!(cluster.drive_one_block(512));
    let replay =
        cluster.sign_native(SKYREY_SETTLEMENT_AUTHORITY_DEV_LABEL, anchor.encode(), "f1-replay");
    expect_rejected_all(&mut cluster, replay);
    cluster.assert_uniform_roots();
    assert_eq!(cluster.ledger("val_a").skyrey_settlements.len(), 1);
}
