//! SunRey Testnet-2: the operated test network (ADR-0060).
//!
//! Testnet-1 uses validator keys that are published in this repository, which
//! is right for CI and wrong for a network people connect to. Testnet-2 derives
//! every key from one operator secret held only by the deployment, and commits
//! the public keys and the three transaction authorities into genesis.

use sunrey_wallet::{encode_address, parse_address, AddressAlgorithm, AddressClass};

use crate::chain::{ChainAuthorities, Genesis};
use crate::consensus::{ConsensusParams, Validator, ValidatorSet};
use crate::crypto::{sha256, DomainKey, KeyDomain};
use crate::error::{NodeError, NodeResult};

pub const TESTNET_2_NETWORK_ID: &str = "net_sunrey_testnet_2";
pub const TESTNET_2_CHAIN_ID: &str = "chn_sunrey_testnet_2";
/// 2026-12-27T00:00:00Z.
pub const TESTNET_2_GENESIS_TIME_MS: u64 = 1_798_329_600_000;
pub const TESTNET_2_VALIDATORS: [&str; 7] = ["A", "B", "C", "D", "E", "F", "G"];
pub const DEFAULT_BLOCK_INTERVAL_MS: u64 = 10_000;
pub const MIN_SECRET_BYTES: usize = 32;

const KEY_DOMAIN: &[u8] = b"SUNREY-TESTNET-2-KEY-V1\0";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Role {
    /// Signs test issuance of SunRey Coin and MoonRey Coin.
    Issuance,
    /// Signs world-data anchors.
    WorldData,
    /// Signs SkyRey settlement anchors and epoch emission.
    SkyreySettlement,
    /// Holds test units for the operator. No protocol authority.
    Treasury,
}

impl Role {
    pub fn parse(value: &str) -> NodeResult<Self> {
        match value {
            "issuance" => Ok(Self::Issuance),
            "world-data" => Ok(Self::WorldData),
            "skyrey-settlement" => Ok(Self::SkyreySettlement),
            "treasury" => Ok(Self::Treasury),
            other => Err(NodeError::Validation(format!("unknown role {other}"))),
        }
    }

    fn label(self) -> &'static str {
        match self {
            Self::Issuance => "authority/issuance",
            Self::WorldData => "authority/world-data",
            Self::SkyreySettlement => "authority/skyrey-settlement",
            Self::Treasury => "wallet/treasury",
        }
    }
}

/// Operator secret. Never printed, logged or persisted.
pub struct OperatorSecret(Vec<u8>);

impl OperatorSecret {
    pub fn new(value: &str) -> NodeResult<Self> {
        let trimmed = value.trim();
        if trimmed.len() < MIN_SECRET_BYTES {
            return Err(NodeError::Validation(format!(
                "the testnet operator secret needs at least {MIN_SECRET_BYTES} characters"
            )));
        }
        Ok(Self(trimmed.as_bytes().to_vec()))
    }

    pub fn from_env() -> NodeResult<Self> {
        let value = std::env::var("SUNREY_TESTNET_SECRET")
            .map_err(|_| NodeError::Validation("SUNREY_TESTNET_SECRET is not set".into()))?;
        Self::new(&value)
    }

    fn seed(&self, label: &str) -> [u8; 32] {
        let mut framed = KEY_DOMAIN.to_vec();
        framed.extend_from_slice(&(self.0.len() as u32).to_be_bytes());
        framed.extend_from_slice(&self.0);
        framed.extend_from_slice(label.as_bytes());
        sha256(&framed)
    }

    pub fn consensus_key(&self, validator: &str) -> DomainKey {
        DomainKey::from_seed(
            KeyDomain::ValidatorConsensus,
            self.seed(&format!("validator/{validator}/consensus")),
        )
    }

    pub fn p2p_seed(&self, validator: &str) -> [u8; 32] {
        self.seed(&format!("validator/{validator}/p2p"))
    }

    pub fn wallet(&self, role: Role) -> DomainKey {
        DomainKey::from_seed(KeyDomain::TxWallet, self.seed(role.label()))
    }

    pub fn wallet_seed(&self, role: Role) -> [u8; 32] {
        self.seed(role.label())
    }
}

/// The only actor id a key may use on an operated network.
pub fn address_of(network_id: &str, public_key: &[u8; 32]) -> NodeResult<String> {
    encode_address(
        network_id,
        AddressClass::SingleKey,
        AddressAlgorithm::Ed25519V1,
        public_key,
    )
    .map(|address| address.text)
    .map_err(|e| NodeError::Validation(format!("address: {e}")))
}

pub fn require_address(network_id: &str, text: &str) -> NodeResult<()> {
    parse_address(text, Some(network_id))
        .map(|_| ())
        .map_err(|e| NodeError::Validation(format!("recipient address: {e}")))
}

#[derive(Clone)]
pub struct OperatedNetwork {
    pub genesis: Genesis,
    pub validators: ValidatorSet,
    pub params: ConsensusParams,
}

pub fn testnet_2(secret: &OperatorSecret, block_interval_ms: u64) -> NodeResult<OperatedNetwork> {
    if block_interval_ms == 0 {
        return Err(NodeError::Validation(
            "an operated network needs a block interval".into(),
        ));
    }
    let records = TESTNET_2_VALIDATORS
        .iter()
        .map(|name| Validator::new(*name, &secret.consensus_key(name), 1))
        .collect::<NodeResult<Vec<_>>>()?;
    let validators = ValidatorSet::new(1, records)?;
    let mut genesis = Genesis::testnet_1();
    genesis.network_id = TESTNET_2_NETWORK_ID.into();
    genesis.chain_id = TESTNET_2_CHAIN_ID.into();
    genesis.created_at_ms = TESTNET_2_GENESIS_TIME_MS;
    genesis.validator_set_hash = validators.hash();
    genesis.authorities = Some(ChainAuthorities {
        issuance: secret.wallet(Role::Issuance).public_key(),
        world_data: secret.wallet(Role::WorldData).public_key(),
        skyrey_settlement: secret.wallet(Role::SkyreySettlement).public_key(),
    });
    genesis.hash = genesis.compute_hash();
    Ok(OperatedNetwork {
        genesis,
        validators,
        params: ConsensusParams::operated(block_interval_ms),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const SECRET: &str = "unit-test-operator-secret-0123456789";

    #[test]
    fn genesis_is_deterministic_and_secret_bound() {
        let a = testnet_2(&OperatorSecret::new(SECRET).unwrap(), 1_000).unwrap();
        let b = testnet_2(&OperatorSecret::new(SECRET).unwrap(), 5_000).unwrap();
        let c = testnet_2(&OperatorSecret::new(&format!("{SECRET}x")).unwrap(), 1_000).unwrap();
        assert_eq!(a.genesis.hash, b.genesis.hash);
        assert_ne!(a.genesis.hash, c.genesis.hash);
        assert!(OperatorSecret::new("short").is_err());
    }

    #[test]
    fn published_testnet_1_keys_are_not_reused() {
        let net = testnet_2(&OperatorSecret::new(SECRET).unwrap(), 1_000).unwrap();
        let fixture = crate::consensus::SevenValidatorFixture::testnet();
        for validator in &net.validators.validators {
            assert!(fixture
                .set
                .by_key(&validator.consensus_public_key)
                .is_none());
        }
    }
}
