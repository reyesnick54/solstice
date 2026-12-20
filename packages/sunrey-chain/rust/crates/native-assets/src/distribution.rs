//! SkyRey epoch distribution Merkle root (sorted recipient leaves).

use sha2::{Digest, Sha256};
use sunrey_protocol::{domain_payload, encode_string, encode_u128};

use crate::error::AssetError;

pub const DISTRIBUTION_LEAF_DOMAIN: &str = "sunrey/civic/distribution_leaf/v1";
pub const DISTRIBUTION_MERKLE_DOMAIN: &str = "sunrey.merkle.v1";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DistributionEntry {
    pub recipient: String,
    pub quantity: u128,
}

fn domain_hash(domain: &str, payload: &[u8]) -> [u8; 32] {
    let framed = domain_payload(domain, payload);
    Sha256::digest(&framed).into()
}

pub fn distribution_leaf_hash(recipient: &str, quantity: u128) -> [u8; 32] {
    let mut payload = Vec::new();
    encode_string(&mut payload, recipient);
    encode_u128(&mut payload, quantity);
    domain_hash(DISTRIBUTION_LEAF_DOMAIN, &payload)
}

pub fn distribution_merkle_root(entries: &[DistributionEntry]) -> Result<[u8; 32], AssetError> {
    if entries.is_empty() {
        return Ok(domain_hash(DISTRIBUTION_MERKLE_DOMAIN, b"empty"));
    }
    let mut sorted: Vec<&DistributionEntry> = entries.iter().collect();
    sorted.sort_by(|a, b| a.recipient.cmp(&b.recipient));
    let mut level: Vec<[u8; 32]> = sorted
        .iter()
        .map(|e| distribution_leaf_hash(&e.recipient, e.quantity))
        .collect();
    while level.len() > 1 {
        let mut next = Vec::with_capacity(level.len().div_ceil(2));
        for pair in level.chunks(2) {
            if pair.len() == 1 {
                next.push(pair[0]);
            } else {
                let mut payload = Vec::with_capacity(64);
                payload.extend_from_slice(&pair[0]);
                payload.extend_from_slice(&pair[1]);
                next.push(domain_hash(DISTRIBUTION_MERKLE_DOMAIN, &payload));
            }
        }
        level = next;
    }
    Ok(level[0])
}

pub fn validate_distribution(entries: &[DistributionEntry]) -> Result<u128, AssetError> {
    let mut sum = 0u128;
    let mut seen = std::collections::BTreeSet::new();
    for entry in entries {
        if entry.recipient.is_empty() || entry.quantity == 0 {
            return Err(AssetError::StatelessInvalid);
        }
        if !seen.insert(entry.recipient.clone()) {
            return Err(AssetError::StatelessInvalid);
        }
        sum = sum.checked_add(entry.quantity).ok_or(AssetError::Overflow)?;
    }
    Ok(sum)
}