//! Civic `EvidenceAnchor` authority registry (SkyRey Wave 4 / F1).
//!
//! Civic integrity batches use schema ids under `sunrey.civic_integrity.` and
//! must be signed by a governance-registered anchor authority (`key_id`).

use sunrey_protocol::{DEVNET_NETWORK_ID, TESTNET_1_NETWORK_ID};
use sunrey_state::{ChainView, ObjectStore, NS_OBJECT};

pub const CIVIC_EVIDENCE_ANCHOR_AUTHORITY_PREFIX: &[u8] = b"civic.evidence_anchor.authority.";

pub const TESTNET_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_KEY_ID: &str = "civic-testnet-evidence-anchor-v1";

pub fn civic_evidence_schema_requires_registered_authority(schema_id: &str) -> bool {
    schema_id.starts_with("sunrey.civic_integrity.")
}

/// Reserved for genesis / governance registration — not arbitrary `SET_OBJECT` writes.
pub fn civic_evidence_anchor_object_key_reserved(object_key: &str) -> bool {
    object_key
        .as_bytes()
        .starts_with(CIVIC_EVIDENCE_ANCHOR_AUTHORITY_PREFIX)
}

fn authority_object_key(key_id: &str) -> Vec<u8> {
    let mut raw = Vec::with_capacity(CIVIC_EVIDENCE_ANCHOR_AUTHORITY_PREFIX.len() + key_id.len());
    raw.extend_from_slice(CIVIC_EVIDENCE_ANCHOR_AUTHORITY_PREFIX);
    raw.extend_from_slice(key_id.as_bytes());
    ObjectStore::namespaced(NS_OBJECT, &raw)
}

pub fn register_civic_evidence_anchor_authority(view: &mut ChainView, key_id: &str) {
    if key_id.is_empty() {
        return;
    }
    let key = authority_object_key(key_id);
    view.store.put(key, vec![1]);
}

pub fn is_registered_civic_evidence_anchor_authority(view: &ChainView, key_id: &str) -> bool {
    if key_id.is_empty() {
        return false;
    }
    let key = authority_object_key(key_id);
    view.store.contains(&key)
}

pub fn tx_has_registered_civic_evidence_anchor_authority(
    view: &ChainView,
    auth: &[sunrey_protocol::SignatureDescriptor],
) -> bool {
    auth.iter()
        .any(|descriptor| is_registered_civic_evidence_anchor_authority(view, &descriptor.key_id))
}

pub fn install_testnet_civic_evidence_anchor_authorities(view: &mut ChainView, network_id: &str) {
    if network_id == TESTNET_1_NETWORK_ID || network_id == DEVNET_NETWORK_ID {
        register_civic_evidence_anchor_authority(
            view,
            TESTNET_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_KEY_ID,
        );
    }
}
