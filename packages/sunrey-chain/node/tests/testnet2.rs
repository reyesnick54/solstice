//! Operated Testnet-2: authority rules, certified storage and a real
//! seven-validator network that is crashed and restarted.

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};

use sunrey_chain_node::chain::{Block, DevChain, Genesis, Transaction};
use sunrey_chain_node::consensus::types::VoteType;
use sunrey_chain_node::consensus::vote::SignedVote;
use sunrey_chain_node::consensus::{CommitCertificate, ConsensusSigner};
use sunrey_chain_node::crypto::{DomainKey, KeyDomain};
use sunrey_chain_node::identity::{PeerAddress, PeerIdentity};
use sunrey_chain_node::native_assets::{encode_with_auth, sign_authorization};
use sunrey_chain_node::node::{ConsensusNodeConfig, DevelopmentNode, NodeConfig};
use sunrey_chain_node::peer::PeerLimits;
use sunrey_chain_node::testnet::{
    address_of, testnet_2, OperatedNetwork, OperatorSecret, Role, TESTNET_2_CHAIN_ID,
    TESTNET_2_NETWORK_ID, TESTNET_2_VALIDATORS,
};
use sunrey_chain_node::world_anchor::WorldAnchorPayload;
use sunrey_native_assets::{
    faucet_payload, AssetQuantity, FaucetRequest, IssuanceAuthorization, NativeAssetId,
    NativeAssetPayload,
};

const SECRET: &str = "integration-test-operator-secret-0123456789";

fn secret() -> OperatorSecret {
    OperatorSecret::new(SECRET).unwrap()
}

fn network() -> OperatedNetwork {
    testnet_2(&secret(), 200).unwrap()
}

fn temp_dir(label: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!(
        "sunrey-testnet2-{label}-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

fn addr(key: &DomainKey) -> String {
    address_of(TESTNET_2_NETWORK_ID, &key.public_key()).unwrap()
}

fn signed(key: &DomainKey, actor: &str, nonce: u64, payload: Vec<u8>) -> Transaction {
    Transaction::sign(
        key,
        TESTNET_2_NETWORK_ID,
        TESTNET_2_CHAIN_ID,
        actor,
        nonce,
        payload,
        0,
    )
    .unwrap()
}

fn issue(signer: [u8; 32], asset_id: NativeAssetId, to: &str, units: u128, id: &str) -> Vec<u8> {
    let payload = faucet_payload(&FaucetRequest {
        asset_id,
        recipient: to.into(),
        quantity: units,
        authorization_id: id.into(),
    })
    .unwrap();
    let mut auth = IssuanceAuthorization {
        authorization_id: id.into(),
        asset_id,
        recipient: to.into(),
        quantity: units,
        issuance_policy: payload.issuance_policy.clone(),
        proof_reference: payload.proof_reference.clone(),
        governance_policy_reference: "test".into(),
        expiration_height: 0,
        issuer: "dev.faucet.authority".into(),
        suite_id: String::new(),
        algorithm_id: String::new(),
        public_key: Vec::new(),
        signature: Vec::new(),
        network_id: TESTNET_2_NETWORK_ID.into(),
        chain_id: TESTNET_2_CHAIN_ID.into(),
    };
    sign_authorization(&mut auth, &signer);
    encode_with_auth(&payload, &auth)
}

fn transfer(from: &str, to: &str, units: u128) -> Vec<u8> {
    NativeAssetPayload::transfer(
        from,
        to,
        AssetQuantity::new(NativeAssetId::SunReyCoin, units).unwrap(),
    )
    .encode()
}

fn anchor(root: u8) -> WorldAnchorPayload {
    WorldAnchorPayload {
        coin_domain: NativeAssetId::MoonReyCoin,
        source_id: "test-source".into(),
        dataset_id: "test-dataset".into(),
        license_id: "test-license".into(),
        schema_id: "sunrey.world.observation.v1".into(),
        merkle_root: [root; 32],
        leaf_count: 3,
        window_from_ms: 1,
        window_to_ms: 2,
    }
}

/// Finalize one block the way seven validators would.
fn commit(chain: &mut DevChain, network: &OperatedNetwork, txs: Vec<Transaction>) -> Block {
    let time = network.genesis.created_at_ms + (chain.height() + 1) * 1_000;
    let block = chain.propose_block(txs, time).unwrap();
    let certificate = certify(network, &block);
    chain.apply_certified(block.clone(), &certificate).unwrap();
    block
}

fn certify(network: &OperatedNetwork, block: &Block) -> CommitCertificate {
    let votes = TESTNET_2_VALIDATORS
        .iter()
        .map(|name| {
            let mut signer = ConsensusSigner::new(secret().consensus_key(name)).unwrap();
            SignedVote::sign(
                &mut signer,
                TESTNET_2_NETWORK_ID,
                TESTNET_2_CHAIN_ID,
                block.header.height,
                0,
                VoteType::Precommit,
                Some(block.block_id),
            )
            .unwrap()
        })
        .collect();
    CommitCertificate::from_votes(
        TESTNET_2_NETWORK_ID.into(),
        TESTNET_2_CHAIN_ID.into(),
        block.header.height,
        0,
        block.block_id,
        block.header.state_root,
        &network.validators,
        votes,
    )
    .unwrap()
}

#[test]
fn only_the_issuance_authority_can_issue() {
    let network = network();
    let chain = DevChain::new(network.genesis.clone());
    let stranger = DomainKey::generate(KeyDomain::TxWallet);
    let me = addr(&stranger);
    let coin = NativeAssetId::SunReyCoin;

    // Self-signed authorization, the hole this network closes.
    let own = issue(stranger.seed_bytes(), coin, &me, 10, "x");
    assert!(chain
        .check_admissible(&signed(&stranger, &me, 1, own))
        .is_err());

    // A real authorization cannot be submitted by someone else either.
    let real = issue(secret().wallet_seed(Role::Issuance), coin, &me, 10, "x");
    assert!(chain
        .check_admissible(&signed(&stranger, &me, 1, real.clone()))
        .is_err());

    let authority = secret().wallet(Role::Issuance);
    chain
        .check_admissible(&signed(&authority, &addr(&authority), 1, real))
        .unwrap();
}

#[test]
fn only_the_holder_can_spend() {
    let network = network();
    let mut chain = DevChain::new(network.genesis.clone());
    let authority = secret().wallet(Role::Issuance);
    let alice = DomainKey::generate(KeyDomain::TxWallet);
    let mallory = DomainKey::generate(KeyDomain::TxWallet);
    let (a, m) = (addr(&alice), addr(&mallory));
    let payload = issue(
        secret().wallet_seed(Role::Issuance),
        NativeAssetId::SunReyCoin,
        &a,
        100,
        "seed",
    );
    commit(
        &mut chain,
        &network,
        vec![signed(&authority, &addr(&authority), 1, payload)],
    );

    // Naming Alice in the payload, and naming Alice as the actor.
    assert!(chain
        .check_admissible(&signed(&mallory, &m, 1, transfer(&a, &m, 100)))
        .is_err());
    assert!(chain
        .check_admissible(&signed(&mallory, &a, 1, transfer(&a, &m, 100)))
        .is_err());
    // A typo must not burn coins.
    assert!(chain
        .check_admissible(&signed(&alice, &a, 1, transfer(&a, "alice", 1)))
        .is_err());

    commit(
        &mut chain,
        &network,
        vec![signed(&alice, &a, 1, transfer(&a, &m, 40))],
    );
    assert_eq!(chain.assets.available(&a, NativeAssetId::SunReyCoin), 60);
    assert_eq!(chain.assets.available(&m, NativeAssetId::SunReyCoin), 40);
}

#[test]
fn data_anchors_never_change_a_coin() {
    let network = network();
    let mut chain = DevChain::new(network.genesis.clone());
    let data = secret().wallet(Role::WorldData);
    let before = chain.assets.canonical_bytes();
    let payload = anchor(7);
    let tx = signed(&data, &addr(&data), 1, payload.encode().unwrap());

    let stranger = DomainKey::generate(KeyDomain::TxWallet);
    let forged = signed(&stranger, &addr(&stranger), 1, payload.encode().unwrap());
    assert!(chain.check_admissible(&forged).is_err());

    let root = chain.state_root();
    commit(&mut chain, &network, vec![tx]);
    assert_eq!(chain.assets.canonical_bytes(), before);
    assert_ne!(chain.state_root(), root, "the anchor is committed to state");
    assert_eq!(
        chain
            .anchors
            .totals(NativeAssetId::MoonReyCoin)
            .observations,
        3
    );

    let again = signed(&data, &addr(&data), 2, payload.encode().unwrap());
    assert!(chain.check_admissible(&again).is_err(), "duplicate batch");
}

#[test]
fn unknown_payloads_are_refused() {
    let chain = DevChain::new(network().genesis);
    let key = DomainKey::generate(KeyDomain::TxWallet);
    let tx = signed(&key, &addr(&key), 1, b"anything".to_vec());
    assert!(chain.check_admissible(&tx).is_err());
}

#[test]
fn proposals_need_a_sane_clock() {
    let network = network();
    let chain = DevChain::new(network.genesis.clone());
    let genesis_time = network.genesis.created_at_ms;
    let now = genesis_time + 60_000;
    let at = |time| chain.propose_block(Vec::new(), time).unwrap();
    assert!(chain.validate_proposal(&at(genesis_time), now).is_err());
    assert!(chain.validate_proposal(&at(now + 60_000), now).is_err());
    chain.validate_proposal(&at(now), now).unwrap();
}

#[test]
fn the_chain_log_survives_a_torn_write_and_refuses_damage() {
    let network = network();
    let dir = temp_dir("log");
    let mut chain = DevChain::open(&dir, network.genesis.clone()).unwrap();
    // Past the in-memory window, so old blocks must come from disk.
    for _ in 0..300 {
        commit(&mut chain, &network, Vec::new());
    }
    let root = chain.state_root();
    assert_eq!(chain.block_by_height(1).unwrap().header.height, 1);
    assert_eq!(chain.certified_block(300).unwrap().1.height, 300);
    drop(chain);

    let path = dir.join("chain.log");
    let clean = std::fs::read(&path).unwrap();
    std::fs::write(&path, &clean[..clean.len() - 40]).unwrap();
    let reopened = DevChain::open(&dir, network.genesis.clone()).unwrap();
    assert_eq!(reopened.height(), 299);
    assert_eq!(reopened.state_root(), root);
    drop(reopened);

    let mut damaged = clean;
    let middle = damaged.len() / 2;
    damaged[middle] ^= 0xff;
    std::fs::write(&path, damaged).unwrap();
    assert!(DevChain::open(&dir, network.genesis).is_err());
    let _ = std::fs::remove_dir_all(dir);
}

struct Cluster {
    network: OperatedNetwork,
    root: PathBuf,
    base_port: u16,
    nodes: Vec<Option<Arc<DevelopmentNode>>>,
}

impl Cluster {
    async fn start(root: &Path, base_port: u16) -> Self {
        let mut cluster = Self {
            network: network(),
            root: root.to_path_buf(),
            base_port,
            nodes: vec![None; TESTNET_2_VALIDATORS.len()],
        };
        for index in 0..TESTNET_2_VALIDATORS.len() {
            cluster.launch(index).await;
        }
        cluster
    }

    async fn launch(&mut self, index: usize) {
        let name = TESTNET_2_VALIDATORS[index];
        let dir = self.root.join(name);
        std::fs::create_dir_all(&dir).unwrap();
        PeerIdentity::from_seed(secret().p2p_seed(name))
            .persist(&dir)
            .unwrap();
        let port = self.base_port + index as u16;
        let mut config = NodeConfig::development(
            name,
            dir,
            format!("127.0.0.1:{port}").parse().unwrap(),
            "127.0.0.1:0".parse().unwrap(),
        );
        config.genesis = self.network.genesis.clone();
        config.limits = PeerLimits::operated(TESTNET_2_VALIDATORS.len());
        config.seeds = (0..index as u16)
            .map(|peer| PeerAddress {
                host: "127.0.0.1".into(),
                port: self.base_port + peer,
            })
            .collect();
        config.consensus = Some(ConsensusNodeConfig {
            validator_name: name.into(),
            consensus_key: secret().consensus_key(name),
            validator_set: self.network.validators.clone(),
            params: self.network.params,
        });
        // The transport releases its port asynchronously after a stop.
        let deadline = Instant::now() + Duration::from_secs(10);
        loop {
            let node = Arc::new(DevelopmentNode::open(config.clone()).unwrap());
            match node.start().await {
                Ok(_) => {
                    self.nodes[index] = Some(node);
                    return;
                }
                Err(err) if Instant::now() > deadline => panic!("start {name}: {err}"),
                Err(_) => tokio::time::sleep(Duration::from_millis(100)).await,
            }
        }
    }

    async fn stop(&mut self, index: usize) {
        if let Some(node) = self.nodes[index].take() {
            node.shutdown().await;
        }
    }

    fn heights(&self) -> Vec<u64> {
        self.nodes.iter().flatten().map(|n| n.height()).collect()
    }

    async fn reach(&self, height: u64) {
        let deadline = Instant::now() + Duration::from_secs(60);
        while self.heights().iter().any(|h| *h < height) {
            assert!(
                Instant::now() < deadline,
                "stalled at {:?}, wanted {height}",
                self.heights()
            );
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
    }

    fn assert_no_fork(&self) {
        let common = *self.heights().iter().min().unwrap();
        for height in 1..=common {
            let ids: Vec<_> = self
                .nodes
                .iter()
                .flatten()
                .map(|n| n.chain.lock().block_by_height(height).unwrap().block_id)
                .collect();
            assert!(ids.windows(2).all(|w| w[0] == w[1]), "fork at {height}");
        }
        assert!(self.nodes.iter().flatten().all(|n| n.halted().is_none()));
    }
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn seven_validators_keep_finalizing_through_faults_and_restarts() {
    let root = temp_dir("cluster");
    let mut cluster = Cluster::start(&root, 29_410).await;
    // Testnet-1 stopped at height 3; this must simply keep going.
    cluster.reach(12).await;

    cluster.stop(1).await;
    cluster.stop(5).await;
    let height = cluster.heights()[0];
    cluster.reach(height + 5).await;

    // A returning validator catches up from its peers' certified blocks.
    cluster.launch(1).await;
    cluster.launch(5).await;
    let height = *cluster.heights().iter().max().unwrap();
    cluster.reach(height + 3).await;
    cluster.assert_no_fork();

    // Everyone at once, as a host restart would do.
    for index in 0..TESTNET_2_VALIDATORS.len() {
        cluster.stop(index).await;
    }
    for index in 0..TESTNET_2_VALIDATORS.len() {
        cluster.launch(index).await;
    }
    assert!(cluster.heights().iter().all(|h| *h >= height));
    cluster.reach(height + 8).await;
    cluster.assert_no_fork();
    let _ = std::fs::remove_dir_all(root);
}

#[test]
fn development_genesis_is_unchanged() {
    // Existing networks keep their identity: no authorities, same hash input.
    assert!(!Genesis::development().is_operated());
    assert!(!Genesis::testnet_1().is_operated());
}
