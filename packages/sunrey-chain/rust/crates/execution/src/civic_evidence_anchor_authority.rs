//! Registered signers for civic `EvidenceAnchor` transactions (SkyRey testnet).

use sunrey_crypto::SigningSecret;
use sunrey_protocol::{RejectReason, SignedTransaction, TESTNET_1_NETWORK_ID};
use sunrey_state::{ChainView, ObjectStore, NS_SYSTEM};

pub const SKYREY_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_TESTNET: &str =
    "skyrey.civic.evidence.anchor.authority.testnet";

const REGISTRY_OBJECT_KEY: &[u8] = b"skyrey.civic.evidence.anchor.authority.registry.v1";

fn registry_store_key() -> Vec<u8> {
    ObjectStore::namespaced(NS_SYSTEM, REGISTRY_OBJECT_KEY)
}

pub fn labeled_development_secret(label: &str) -> SigningSecret {
    use sha2::{Digest, Sha256};
    let digest =
        Sha256::digest(format!("SUNREY_CONSENSUS_DEV_KEY_{label}_NOT_FOR_PRODUCTION").as_bytes());
    let mut bytes = [0u8; 32];
    bytes.copy_from_slice(&digest);
    SigningSecret::from_bytes(bytes)
}

pub fn register_civic_evidence_anchor_authority(
    view: &mut ChainView,
    issuer: &str,
    public_key: &[u8],
) -> Result<(), RejectReason> {
    if issuer.is_empty() || public_key.len() != 32 {
        return Err(RejectReason::StatelessInvalid);
    }
    let mut registry = load_civic_evidence_anchor_authority_registry(view);
    if let Some(existing) = registry.get(issuer) {
        if existing != public_key {
            return Err(RejectReason::StatelessInvalid);
        }
        return Ok(());
    }
    registry.insert(issuer.to_string(), public_key.to_vec());
    store_civic_evidence_anchor_authority_registry(view, &registry);
    Ok(())
}

pub fn install_testnet_civic_evidence_anchor_authority(view: &mut ChainView, network_id: &str) {
    if network_id != TESTNET_1_NETWORK_ID {
        return;
    }
    let secret = labeled_development_secret("civic.evidence.anchor.authority");
    register_civic_evidence_anchor_authority(
        view,
        SKYREY_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_TESTNET,
        &secret.public_key(),
    )
    .expect("testnet civic evidence anchor authority installs");
}

pub fn require_civic_evidence_anchor_signer(
    view: &ChainView,
    tx: &SignedTransaction,
) -> Result<(), RejectReason> {
    let registry = load_civic_evidence_anchor_authority_registry(view);
    if registry.is_empty() {
        return Ok(());
    }
    let descriptor = tx
        .auth
        .first()
        .ok_or(RejectReason::InvalidSignatureDescriptor)?;
    if registry.values().any(|pk| pk == &descriptor.public_key) {
        return Ok(());
    }
    Err(RejectReason::UnauthorizedIssuance)
}

fn load_civic_evidence_anchor_authority_registry(
    view: &ChainView,
) -> std::collections::BTreeMap<String, Vec<u8>> {
    let key = registry_store_key();
    let Some(bytes) = view.store.get(&key) else {
        return std::collections::BTreeMap::new();
    };
    decode_authority_registry(&bytes).unwrap_or_default()
}

fn store_civic_evidence_anchor_authority_registry(
    view: &mut ChainView,
    registry: &std::collections::BTreeMap<String, Vec<u8>>,
) {
    let key = registry_store_key();
    view.store.put(key, encode_authority_registry(registry));
}

fn encode_authority_registry(registry: &std::collections::BTreeMap<String, Vec<u8>>) -> Vec<u8> {
    use sunrey_protocol::encode_string;
    let mut out = Vec::new();
    sunrey_protocol::encode_u32(&mut out, registry.len() as u32);
    for (issuer, pk) in registry {
        encode_string(&mut out, issuer);
        sunrey_protocol::encode_u32(&mut out, pk.len() as u32);
        out.extend_from_slice(pk);
    }
    out
}

fn decode_authority_registry(
    bytes: &[u8],
) -> Result<std::collections::BTreeMap<String, Vec<u8>>, RejectReason> {
    use sunrey_protocol::{decode_string, decode_u32};
    let mut input = bytes;
    let count = decode_u32(&mut input).map_err(|_| RejectReason::StatelessInvalid)? as usize;
    let mut registry = std::collections::BTreeMap::new();
    for _ in 0..count {
        let issuer = decode_string(&mut input).map_err(|_| RejectReason::StatelessInvalid)?;
        let pk_len = decode_u32(&mut input).map_err(|_| RejectReason::StatelessInvalid)? as usize;
        if input.len() < pk_len {
            return Err(RejectReason::StatelessInvalid);
        }
        let pk = input[..pk_len].to_vec();
        input = &input[pk_len..];
        registry.insert(issuer, pk);
    }
    if !input.is_empty() {
        return Err(RejectReason::StatelessInvalid);
    }
    Ok(registry)
}