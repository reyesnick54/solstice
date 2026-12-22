//! Shared helpers for SkyRey four-validator qualification (S4).
#![allow(dead_code)]

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};
use sunrey_consensus::{
    development_secret, four_validator_set, ConsensusAdapter, ConsensusEngine, ConsensusOutput,
    ConsensusStep, EngineConfig, EnginePaths, ExecutionConsensusAdapter, Round, HARNESS_VALIDATORS,
};
use sunrey_crypto::{schema_registry_hash, DevEd25519Sha256Suite};
use sunrey_crypto::{CryptoSuite, DEV_ALGORITHM_ID, DEV_SUITE_ID};
use sunrey_execution::load_assets;
use sunrey_native_assets::{
    wise_emission_total, wise_split_for_parameter_set, CivicSettlementReversalPayload,
    DistributionEntry, EmitEpochPayload, IssuanceAuthorization, NativeAssetId, NativeAssetLedger,
    PseudonymAddressMapping, SettlementContribution, SkyReySettlementAnchorPayload,
    WiseParameterSet, CIVIC_SETTLEMENT_REVERSAL_TX_VERSION_V2, EMIT_EPOCH_TX_VERSION_V2,
    SKYREY_CIVIC_EVIDENCE_ANCHOR_ISSUER_TESTNET, SKYREY_CIVIC_EVIDENCE_ANCHOR_POLICY,
    SKYREY_CIVIC_EVIDENCE_ANCHOR_SCHEMA, SKYREY_CIVIC_SETTLEMENT_ISSUER_TESTNET,
    SKYREY_CIVIC_SETTLEMENT_REVERSAL_POLICY,
    SKYREY_TESTNET_BLOCKS_PER_EPOCH_V3, SKYREY_TESTNET_PARAMETER_SET_VERSION,
    SKYREY_TESTNET_V3_PARAMETER_SET_VERSION,
};
use sunrey_protocol::{
    encode_evidence_anchor_payload, local_dev_genesis, testnet_1_genesis, EvidenceAnchorPayload,
    GenesisV1, SignedTransaction, TransactionFamily, UnsignedTransaction, SCHEMA_VERSION, SRCB_CODEC_ID,
    TESTNET_1_CHAIN_ID, TESTNET_1_NETWORK_ID,
};

pub type TestnetEngine = ConsensusEngine<ExecutionConsensusAdapter, DevEd25519Sha256Suite>;

pub fn testnet_genesis() -> GenesisV1 {
    let suite = DevEd25519Sha256Suite;
    let schema_hash = schema_registry_hash(&suite);
    testnet_1_genesis(schema_hash.to_vec(), "sunrey.dev.ed25519.v1".to_string())
}

pub fn testnet_engine_config(local_id: &str) -> EngineConfig {
    EngineConfig {
        network_id: TESTNET_1_NETWORK_ID.to_string(),
        chain_id: TESTNET_1_CHAIN_ID.to_string(),
        protocol_version: sunrey_consensus::PROTOCOL_VERSION.to_string(),
        local_id: local_id.into(),
    }
}

pub fn mainnet_profile_genesis() -> GenesisV1 {
    let suite = DevEd25519Sha256Suite;
    let schema_hash = schema_registry_hash(&suite);
    let mut genesis = testnet_1_genesis(schema_hash.to_vec(), "sunrey.dev.ed25519.v1".to_string());
    genesis.network_id = "net_sunrey_mainnet".to_string();
    genesis.chain_id = "chn_sunrey_mainnet".to_string();
    genesis
}

pub fn local_dev_genesis_for_attacks() -> GenesisV1 {
    let suite = DevEd25519Sha256Suite;
    let schema_hash = schema_registry_hash(&suite);
    local_dev_genesis(schema_hash.to_vec(), "sunrey.dev.ed25519.v1".to_string())
}

pub fn testnet_wise_v3_params() -> WiseParameterSet {
    sunrey_native_assets::wise_parameter_set(SKYREY_TESTNET_V3_PARAMETER_SET_VERSION, 1).unwrap()
}

pub struct TestnetCluster {
    pub genesis: GenesisV1,
    pub nodes: BTreeMap<String, TestnetEngine>,
    pub available: BTreeMap<String, bool>,
    pub nonce_by_signer: BTreeMap<String, u64>,
}

impl TestnetCluster {
    pub fn open_ephemeral() -> Self {
        Self::open_with_root(None)
    }

    pub fn open_with_root(root: Option<PathBuf>) -> Self {
        let set = four_validator_set().unwrap();
        let params = sunrey_consensus::ConsensusParams::development();
        let genesis = testnet_genesis();
        let mut nodes = BTreeMap::new();
        let mut available = BTreeMap::new();
        for id in HARNESS_VALIDATORS {
            let secret = development_secret(id);
            let app = ExecutionConsensusAdapter::development(genesis.clone());
            let (wal, signer) = match &root {
                Some(dir) => {
                    let base = dir.join(id);
                    std::fs::create_dir_all(&base).ok();
                    (Some(base.join("consensus.wal")), Some(base.join("signer.bin")))
                }
                None => (None, None),
            };
            let engine = ConsensusEngine::open(
                testnet_engine_config(id),
                DevEd25519Sha256Suite,
                app,
                params.clone(),
                set.clone(),
                Some(secret),
                EnginePaths { wal: wal.as_deref(), signer: signer.as_deref() },
            )
            .unwrap();
            nodes.insert(id.to_string(), engine);
            available.insert(id.to_string(), true);
        }
        Self { genesis, nodes, available, nonce_by_signer: BTreeMap::new() }
    }

    pub fn adapter(&self, id: &str) -> &ExecutionConsensusAdapter {
        &self.nodes[id].app
    }

    pub fn sign_evidence_anchor(
        &mut self,
        signer_label: &str,
        payload: Vec<u8>,
        idempotency_key: &str,
    ) -> SignedTransaction {
        let secret = development_secret(signer_label);
        let nonce = self.nonce_by_signer.entry(signer_label.to_string()).or_insert(0);
        let unsigned = UnsignedTransaction {
            network_id: TESTNET_1_NETWORK_ID.to_string(),
            chain_id: TESTNET_1_CHAIN_ID.to_string(),
            codec_id: SRCB_CODEC_ID.to_string(),
            schema_version: SCHEMA_VERSION,
            family: TransactionFamily::EvidenceAnchor,
            nonce: *nonce,
            idempotency_key: idempotency_key.to_string(),
            payload,
        };
        *nonce += 1;
        self.nodes["val_a"].app.sign_dev_tx(unsigned, &secret).unwrap()
    }

    pub fn sign_native(
        &mut self,
        signer_label: &str,
        payload: Vec<u8>,
        idempotency_key: &str,
    ) -> SignedTransaction {
        let secret = development_secret(signer_label);
        let nonce = self.nonce_by_signer.entry(signer_label.to_string()).or_insert(0);
        let unsigned = UnsignedTransaction {
            network_id: TESTNET_1_NETWORK_ID.to_string(),
            chain_id: TESTNET_1_CHAIN_ID.to_string(),
            codec_id: SRCB_CODEC_ID.to_string(),
            schema_version: SCHEMA_VERSION,
            family: TransactionFamily::NativeAsset,
            nonce: *nonce,
            idempotency_key: idempotency_key.to_string(),
            payload,
        };
        *nonce += 1;
        self.nodes["val_a"].app.sign_dev_tx(unsigned, &secret).unwrap()
    }

    pub fn sign_and_push_all(
        &mut self,
        signer_label: &str,
        payload: Vec<u8>,
        idempotency_key: &str,
    ) {
        let tx = self.sign_native(signer_label, payload, idempotency_key);
        self.push_all(tx);
    }

    pub fn push_all(&mut self, tx: SignedTransaction) {
        for (id, node) in self.nodes.iter_mut() {
            if self.available.get(id).copied().unwrap_or(false) {
                node.app.push_mempool(tx.clone());
            }
        }
    }

    pub fn push_one(&mut self, id: &str, tx: SignedTransaction) {
        if self.available.get(id).copied().unwrap_or(false) {
            self.nodes.get_mut(id).unwrap().app.push_mempool(tx);
        }
    }

    pub fn drive_blocks(&mut self, count: usize) -> usize {
        let mut committed = 0usize;
        for _ in 0..count {
            if self.drive_one_block(512) {
                committed += 1;
            } else {
                break;
            }
        }
        committed
    }

    pub fn fire_timeouts_on_all(&mut self) -> Vec<ConsensusOutput> {
        let mut outputs = Vec::new();
        let ids: Vec<String> = self.nodes.keys().cloned().collect();
        for id in ids {
            if !self.available.get(&id).copied().unwrap_or(false) {
                continue;
            }
            let node = self.nodes.get_mut(&id).unwrap();
            let height = node.state.height;
            let round = node.state.round;
            let kind = match node.state.step {
                ConsensusStep::Propose => sunrey_consensus::TimeoutKind::Propose,
                ConsensusStep::Prevote => sunrey_consensus::TimeoutKind::Prevote,
                ConsensusStep::Precommit | ConsensusStep::Commit => {
                    sunrey_consensus::TimeoutKind::Precommit
                }
                _ => continue,
            };
            outputs.extend(node.on_timeout(kind, height, round).unwrap_or_default());
        }
        outputs
    }

    #[allow(unused_assignments)]
    pub fn drive_one_block(&mut self, max_steps: usize) -> bool {
        let before = self.height();
        let mut pending = Vec::new();
        for (id, node) in self.nodes.iter_mut() {
            if !self.available.get(id).copied().unwrap_or(false) {
                continue;
            }
            if node.state.step == ConsensusStep::Finalized {
                pending.extend(node.advance_after_finalized().unwrap_or_default());
            } else if node.last_finalized.is_none() {
                pending.extend(node.start_round(Round::ZERO).unwrap_or_default());
            }
        }
        let mut idle_rounds = 0usize;
        for _ in 0..max_steps {
            if self.height() > before {
                return true;
            }
            if pending.is_empty() {
                idle_rounds += 1;
                if idle_rounds > 4 {
                    pending.extend(self.fire_timeouts_on_all());
                    idle_rounds = 0;
                }
                if pending.is_empty() {
                    break;
                }
            }
            let batch = std::mem::take(&mut pending);
            idle_rounds = 0;
            for output in batch {
                match output {
                    ConsensusOutput::Proposal(proposal) => {
                        for (id, node) in self.nodes.iter_mut() {
                            if self.available.get(id).copied().unwrap_or(false) {
                                if let Ok(more) = node.receive_proposal(*proposal.clone()) {
                                    pending.extend(more);
                                }
                            }
                        }
                    }
                    ConsensusOutput::Vote(vote) => {
                        for (id, node) in self.nodes.iter_mut() {
                            if self.available.get(id).copied().unwrap_or(false) {
                                let more = match vote.vote_type {
                                    sunrey_consensus::VoteType::Prevote => {
                                        node.receive_prevote(vote.clone())
                                    }
                                    sunrey_consensus::VoteType::Precommit => {
                                        node.receive_precommit(vote.clone())
                                    }
                                };
                                if let Ok(more) = more {
                                    pending.extend(more);
                                }
                            }
                        }
                    }
                    ConsensusOutput::Finalized(_) | ConsensusOutput::Evidence(_) => {}
                    ConsensusOutput::TimeoutScheduled { .. } => {}
                }
            }
        }
        self.height() > before
    }

    pub fn assert_uniform_roots(&self) {
        use sunrey_consensus::ConsensusAdapter;
        let roots: Vec<_> = self.nodes.values().map(|n| n.app.state_commitment()).collect();
        assert!(roots.windows(2).all(|w| w[0] == w[1]), "validators diverged on app hash");
        let supplies: Vec<_> = self
            .nodes
            .values()
            .map(|n| load_assets(&n.app.view).unwrap().supply(NativeAssetId::SkyReyCoin))
            .collect();
        assert!(supplies.windows(2).all(|w| w[0] == w[1]), "validators diverged on SkyRey supply");
    }

    pub fn ledger(&self, id: &str) -> NativeAssetLedger {
        load_assets(&self.nodes[id].app.view).unwrap()
    }

    pub fn height(&self) -> u64 {
        self.nodes["val_a"].app.canonical_height()
    }
}

pub struct DeterministicSeed {
    state: u64,
}

impl DeterministicSeed {
    pub fn new(seed: u64) -> Self {
        Self { state: seed }
    }

    pub fn next_u64(&mut self) -> u64 {
        self.state = self.state.wrapping_mul(6364136223846793005).wrapping_add(1);
        self.state
    }

    pub fn contributor_count(&mut self) -> usize {
        let span = 200 - 20 + 1;
        20 + (self.next_u64() as usize % span)
    }

    pub fn delta_minor(&mut self, pseudonym: &str) -> u128 {
        let mut h = Sha256::new();
        h.update(self.state.to_le_bytes());
        h.update(pseudonym.as_bytes());
        self.next_u64();
        let digest = h.finalize();
        let raw = u64::from_le_bytes(digest[..8].try_into().unwrap());
        (raw % 900_000 + 100_000) as u128
    }
}

pub fn build_epoch_bundle(
    epoch: u64,
    seed: &mut DeterministicSeed,
    params: &WiseParameterSet,
) -> (SkyReySettlementAnchorPayload, EmitEpochPayload) {
    let count = seed.contributor_count();
    let mut contributions = Vec::with_capacity(count);
    let mut mappings = Vec::with_capacity(count);
    for i in 0..count {
        let pseudonym = format!("ver.s4.ep{epoch}.pseudonym.{i:05}");
        let delta = seed.delta_minor(&pseudonym);
        contributions.push(SettlementContribution {
            epoch_pseudonym: pseudonym.clone(),
            delta_r_minor: delta,
        });
        mappings.push(PseudonymAddressMapping {
            epoch_pseudonym: pseudonym,
            testnet_address: format!("tn1_s4_addr_{epoch}_{i:05}"),
        });
    }
    contributions.sort_by(|a, b| a.epoch_pseudonym.cmp(&b.epoch_pseudonym));
    mappings.sort_by(|a, b| a.epoch_pseudonym.cmp(&b.epoch_pseudonym));
    let parameter_set_version = if params.blocks_per_epoch > 0 {
        SKYREY_TESTNET_V3_PARAMETER_SET_VERSION
    } else {
        SKYREY_TESTNET_PARAMETER_SET_VERSION
    }
    .to_string();
    let emission_record_digest = epoch_digest(epoch, "emission-record");
    let anchor = SkyReySettlementAnchorPayload {
        settlement_epoch: epoch,
        settlement_id: format!("civic.settlement.s4.{epoch:04}"),
        recorded_at_utc: format!("2026-12-20T00:{epoch:02}:00.000Z"),
        emission_record_digest,
        parameter_set_version: parameter_set_version.clone(),
        contributions: contributions.clone(),
        mappings: mappings.clone(),
    };
    let anchored = anchor.verify_body(params).unwrap();
    let emission_total = wise_emission_total(anchored.w_q32, params).unwrap();
    let pairs: Vec<(String, u128)> =
        contributions.iter().map(|c| (c.epoch_pseudonym.clone(), c.delta_r_minor)).collect();
    let shares =
        wise_split_for_parameter_set(&parameter_set_version, &pairs, emission_total).unwrap();
    let share_pairs: Vec<(String, u128)> =
        shares.iter().map(|s| (s.epoch_pseudonym.clone(), s.quantity)).collect();
    let distribution_root =
        sunrey_native_assets::skyrey_settlement::settlement_distribution_root_digest(
            &mappings,
            &share_pairs,
        )
        .unwrap();
    let mut by_addr: BTreeMap<String, u128> = BTreeMap::new();
    for share in &shares {
        let addr = mappings
            .iter()
            .find(|m| m.epoch_pseudonym == share.epoch_pseudonym)
            .unwrap()
            .testnet_address
            .clone();
        *by_addr.entry(addr).or_insert(0) += share.quantity;
    }
    let mut distribution: Vec<DistributionEntry> = by_addr
        .into_iter()
        .map(|(recipient, quantity)| DistributionEntry { recipient, quantity })
        .collect();
    distribution.sort_by(|a, b| a.recipient.cmp(&b.recipient));
    let emit = EmitEpochPayload {
        version: EMIT_EPOCH_TX_VERSION_V2,
        asset_id: NativeAssetId::SkyReyCoin,
        epoch,
        settlement_root_digest: Some(anchored.settlement_root_digest),
        emission_record_digest,
        total_quantity: emission_total,
        distribution_root,
        distribution,
        contributions,
        parameter_set_version,
    };
    (anchor, emit)
}

pub fn epoch_digest(epoch: u64, label: &str) -> [u8; 32] {
    let mut h = Sha256::new();
    h.update(label.as_bytes());
    h.update(epoch.to_le_bytes());
    h.finalize().into()
}

pub fn min_anchor_height(epoch: u64) -> u64 {
    epoch.saturating_mul(SKYREY_TESTNET_BLOCKS_PER_EPOCH_V3)
}

pub fn wait_until_height(cluster: &mut TestnetCluster, target: u64) {
    while cluster.height() < target {
        cluster.drive_one_block(512);
        cluster.assert_uniform_roots();
    }
}

pub fn signed_reversal_auth(reversal_id: &str, epoch: u64) -> IssuanceAuthorization {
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
        network_id: TESTNET_1_NETWORK_ID.to_string(),
        chain_id: TESTNET_1_CHAIN_ID.to_string(),
    };
    auth.signature = auth.public_key.clone();
    auth
}

pub fn encode_reversal_tx(
    payload: &CivicSettlementReversalPayload,
    auth: Option<&IssuanceAuthorization>,
) -> Vec<u8> {
    let mut bytes = payload.encode();
    if let Some(authorization) = auth {
        bytes.extend(authorization.encode());
    }
    bytes
}

pub fn reversal_payload_v3(
    epoch: u64,
    corrected: Vec<SettlementContribution>,
    reversal_id: &str,
) -> CivicSettlementReversalPayload {
    CivicSettlementReversalPayload {
        version: CIVIC_SETTLEMENT_REVERSAL_TX_VERSION_V2,
        reversal_id: reversal_id.to_string(),
        epoch,
        reason_code: "S4_QUALIFICATION_CORRECTION".to_string(),
        corrected_distribution: Vec::new(),
        corrected_settlement_contributions: corrected,
        settlement_authority: String::new(),
        evidence_digest: epoch_digest(epoch, reversal_id),
    }
}

pub fn civic_evidence_anchor_payload(
    vault_hash: &str,
    batch_id: &str,
    include_registered_authority: bool,
    wrong_issuer: bool,
) -> Vec<u8> {
    let mut payload = encode_evidence_anchor_payload(&EvidenceAnchorPayload {
        vault_record_hash: vault_hash.to_string(),
        schema_id: SKYREY_CIVIC_EVIDENCE_ANCHOR_SCHEMA.to_string(),
        purpose: format!("cip.evidence.batch.anchor:{batch_id}"),
    });
    if include_registered_authority {
        let secret = development_secret("evidence.batch.authority");
        let issuer = if wrong_issuer {
            "skyrey.civic.evidence.anchor.authority.unregistered"
        } else {
            SKYREY_CIVIC_EVIDENCE_ANCHOR_ISSUER_TESTNET
        };
        let suite = DevEd25519Sha256Suite;
        let mut auth = IssuanceAuthorization {
            authorization_id: format!("civic.evidence.anchor:{batch_id}"),
            asset_id: NativeAssetId::SkyReyCoin,
            recipient: batch_id.to_string(),
            quantity: 0,
            issuance_policy: SKYREY_CIVIC_EVIDENCE_ANCHOR_POLICY.to_string(),
            proof_reference: vault_hash.to_string(),
            governance_policy_reference: "gov.civic.evidence.anchor.testnet.v1".to_string(),
            expiration_height: 10_000_000,
            issuer: issuer.to_string(),
            suite_id: DEV_SUITE_ID.to_string(),
            algorithm_id: DEV_ALGORITHM_ID.to_string(),
            public_key: secret.public_key(),
            signature: vec![],
            network_id: TESTNET_1_NETWORK_ID.to_string(),
            chain_id: TESTNET_1_CHAIN_ID.to_string(),
        };
        auth.signature = suite.sign(&secret, &auth.unsigned_bytes()).expect("sign anchor auth");
        payload.extend_from_slice(&auth.encode());
    }
    payload
}

pub fn expect_rejected_all(cluster: &mut TestnetCluster, tx: SignedTransaction) {
    use sunrey_consensus::ConsensusAdapter;
    let before_roots: Vec<_> = cluster.nodes.values().map(|n| n.app.state_commitment()).collect();
    cluster.push_all(tx);
    cluster.drive_one_block(256);
    cluster.assert_uniform_roots();
    let after: Vec<_> = cluster.nodes.values().map(|n| n.app.state_commitment()).collect();
    assert_eq!(before_roots, after);
}

pub fn temp_dir(label: &str) -> PathBuf {
    let nanos =
        std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
    let path = std::env::temp_dir().join(format!("sunrey-s4-{label}-{nanos}"));
    std::fs::create_dir_all(&path).unwrap();
    path
}

pub fn reopen_validator(root: &Path, id: &str, genesis: &GenesisV1) -> TestnetEngine {
    let set = four_validator_set().unwrap();
    let params = sunrey_consensus::ConsensusParams::development();
    let base = root.join(id);
    let app = ExecutionConsensusAdapter::development(genesis.clone());
    ConsensusEngine::open(
        testnet_engine_config(id),
        DevEd25519Sha256Suite,
        app,
        params,
        set,
        Some(development_secret(id)),
        EnginePaths {
            wal: Some(&base.join("consensus.wal")),
            signer: Some(&base.join("signer.bin")),
        },
    )
    .unwrap()
}
