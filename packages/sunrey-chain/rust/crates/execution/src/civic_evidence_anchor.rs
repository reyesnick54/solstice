//! Registered signers for civic `sunrey.civic_integrity.*` EvidenceAnchor payloads (Wave 4 F1).

use std::collections::BTreeMap;

use sunrey_protocol::{
    decode_bytes, decode_string, decode_u32, encode_bytes, encode_string, encode_u32, RejectReason,
};
use sunrey_state::{ChainView, ObjectStore, NS_OBJECT};

pub const SKYREY_CIVIC_EVIDENCE_ANCHOR_ISSUER_DEVELOPMENT: &str =
    "skyrey.civic.evidence.anchor.authority.development";
pub const SKYREY_CIVIC_EVIDENCE_ANCHOR_ISSUER_TESTNET: &str =
    "skyrey.civic.evidence.anchor.authority.testnet";

const REGISTRY_OBJECT_KEY: &[u8] = b"cip.evidence.anchor.authority.registry";

pub fn is_civic_integrity_evidence_schema(schema_id: &str) -> bool {
    schema_id.starts_with("sunrey.civic_integrity.")
}

pub fn civic_evidence_anchor_issuer_for_network(network_id: &str) -> &'static str {
    if network_id == sunrey_protocol::TESTNET_1_NETWORK_ID {
        SKYREY_CIVIC_EVIDENCE_ANCHOR_ISSUER_TESTNET
    } else {
        SKYREY_CIVIC_EVIDENCE_ANCHOR_ISSUER_DEVELOPMENT
    }
}

fn registry_key() -> Vec<u8> {
    ObjectStore::namespaced(NS_OBJECT, REGISTRY_OBJECT_KEY)
}

fn encode_registry(map: &BTreeMap<String, Vec<u8>>) -> Vec<u8> {
    let mut out = Vec::new();
    encode_u32(&mut out, map.len() as u32);
    for (issuer, key) in map {
        encode_string(&mut out, issuer);
        encode_bytes(&mut out, key);
    }
    out
}

fn decode_registry(bytes: &[u8]) -> Result<BTreeMap<String, Vec<u8>>, RejectReason> {
    let mut input = bytes;
    let count = decode_u32(&mut input).map_err(|_| RejectReason::CorruptStore)? as usize;
    let mut map = BTreeMap::new();
    for _ in 0..count {
        let issuer = decode_string(&mut input).map_err(|_| RejectReason::CorruptStore)?;
        let key = decode_bytes(&mut input).map_err(|_| RejectReason::CorruptStore)?;
        if issuer.is_empty() || key.is_empty() {
            return Err(RejectReason::CorruptStore);
        }
        map.insert(issuer, key);
    }
    if !input.is_empty() {
        return Err(RejectReason::CorruptStore);
    }
    Ok(map)
}

pub fn load_civic_evidence_anchor_authorities(view: &ChainView) -> BTreeMap<String, Vec<u8>> {
    let key = registry_key();
    match view.store.get(&key) {
        Some(bytes) => decode_registry(bytes).unwrap_or_default(),
        None => BTreeMap::new(),
    }
}

pub fn store_civic_evidence_anchor_authorities(
    view: &mut ChainView,
    map: &BTreeMap<String, Vec<u8>>,
) {
    let key = registry_key();
    view.store.put(key, encode_registry(map));
}

pub fn register_civic_evidence_anchor_authority(
    view: &mut ChainView,
    issuer: impl Into<String>,
    public_key: Vec<u8>,
) -> Result<(), RejectReason> {
    let issuer = issuer.into();
    if issuer.is_empty() || public_key.is_empty() {
        return Err(RejectReason::StatelessInvalid);
    }
    let mut map = load_civic_evidence_anchor_authorities(view);
    if let Some(existing) = map.get(&issuer) {
        if existing != &public_key {
            return Err(RejectReason::StatelessInvalid);
        }
        return Ok(());
    }
    map.insert(issuer, public_key);
    store_civic_evidence_anchor_authorities(view, &map);
    Ok(())
}

pub fn require_civic_evidence_anchor_signer(
    view: &ChainView,
    issuer: &str,
    public_key: &[u8],
) -> Result<(), RejectReason> {
    let map = load_civic_evidence_anchor_authorities(view);
    match map.get(issuer) {
        Some(expected) if expected.as_slice() == public_key => Ok(()),
        Some(_) => Err(RejectReason::UnauthorizedIssuance),
        None => Err(RejectReason::UnauthorizedIssuance),
    }
}

#[cfg(test)]
pub fn clear_civic_evidence_anchor_authorities_for_test(view: &mut ChainView) {
    let key = registry_key();
    view.store.put(key, encode_registry(&BTreeMap::new()));
}
