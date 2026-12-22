//! SkyRey authority key manifest (F1 — registered, key-bound authorities).
//!
//! SkyRey settlement anchors, civic settlement reversals and civic evidence
//! batch anchors must be authorized by a **public key registered in chain
//! state**. A free-form `key_id` label is never sufficient, and a
//! self-generated key is always rejected.
//!
//! Authority keys are installed once, at genesis, from this per-network
//! manifest. Networks absent from the manifest get no authority, so every
//! anchor and reversal on them fails closed.
//!
//! The Testnet-1 / Devnet-1 keys below are derived the same way as the
//! development validator keys (`SUNREY_CONSENSUS_DEV_KEY_<label>_NOT_FOR_PRODUCTION`).
//! They are simulation keys: before a public testnet, the operator ceremony
//! replaces them with ceremony-held keys (see `docs/architecture/SKYREY_AUTHORITY_KEYS.md`).
//! Production networks never enable SkyRey emission and have no entry here.

use crate::civic_evidence_anchor::SKYREY_CIVIC_EVIDENCE_ANCHOR_ISSUER_TESTNET;
use crate::civic_settlement::SKYREY_CIVIC_SETTLEMENT_ISSUER_TESTNET;
use crate::error::AssetError;
use crate::state::NativeAssetLedger;

/// Issuer label under which the SkyRey settlement authority key is registered.
pub const SKYREY_SETTLEMENT_AUTHORITY_ISSUER: &str = SKYREY_CIVIC_SETTLEMENT_ISSUER_TESTNET;

/// Dev-key label for the settlement authority (`development_secret(label)`).
pub const SKYREY_SETTLEMENT_AUTHORITY_DEV_LABEL: &str = "skyrey-settlement-authority";
/// Dev-key label for the civic evidence anchor authority.
pub const CIVIC_EVIDENCE_ANCHOR_AUTHORITY_DEV_LABEL: &str = "civic-evidence-anchor-authority";

/// Ed25519 public key of `development_secret("skyrey-settlement-authority")`.
pub const TESTNET_SKYREY_SETTLEMENT_AUTHORITY_PUBLIC_KEY_HEX: &str =
    "d3924fb8c5dffe7a311ee3abd20418b8c00b0c5b18f4bd9ba4965dec48141509";
/// Ed25519 public key of `development_secret("civic-evidence-anchor-authority")`.
pub const TESTNET_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_PUBLIC_KEY_HEX: &str =
    "3e2666d3ad35e9a896ed5f790d096cc2a9e95e0d669cd672426ef44549671132";

/// One manifest row: which issuer label maps to which public key.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct AuthorityManifestEntry {
    pub issuer: &'static str,
    pub public_key_hex: &'static str,
}

const SIMULATION_TESTNET_MANIFEST: &[AuthorityManifestEntry] = &[
    AuthorityManifestEntry {
        issuer: SKYREY_SETTLEMENT_AUTHORITY_ISSUER,
        public_key_hex: TESTNET_SKYREY_SETTLEMENT_AUTHORITY_PUBLIC_KEY_HEX,
    },
    AuthorityManifestEntry {
        issuer: SKYREY_CIVIC_EVIDENCE_ANCHOR_ISSUER_TESTNET,
        public_key_hex: TESTNET_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_PUBLIC_KEY_HEX,
    },
];

/// The authority manifest for `network_id`; empty means "no authority, fail closed".
pub fn authority_manifest_for_network(network_id: &str) -> &'static [AuthorityManifestEntry] {
    match network_id {
        "net_sunrey_testnet_1" | "net_sunrey_devnet_1" => SIMULATION_TESTNET_MANIFEST,
        _ => &[],
    }
}

/// Install the manifest's authorities into a genesis ledger.
pub fn install_network_authorities(
    ledger: &mut NativeAssetLedger,
    network_id: &str,
) -> Result<(), AssetError> {
    for entry in authority_manifest_for_network(network_id) {
        let key = hex::decode(entry.public_key_hex).map_err(|_| AssetError::WrongAuthority)?;
        if entry.issuer == SKYREY_CIVIC_EVIDENCE_ANCHOR_ISSUER_TESTNET {
            ledger.register_civic_evidence_anchor_authority(entry.issuer, key)?;
        } else {
            ledger.register_skyrey_settlement_authority(entry.issuer, key)?;
        }
    }
    Ok(())
}

/// Require that at least one transaction signer is the registered SkyRey
/// settlement authority. Signer signatures are verified at admission
/// (`validate_for_admission` / `validate_tx_static`) against these exact keys.
pub fn require_registered_settlement_signer(
    ledger: &NativeAssetLedger,
    signer_public_keys: &[&[u8]],
) -> Result<(), AssetError> {
    let registered = ledger
        .skyrey_settlement_authorities
        .get(SKYREY_SETTLEMENT_AUTHORITY_ISSUER)
        .ok_or(AssetError::UnauthorizedIssuance)?;
    if signer_public_keys.contains(&registered.as_slice()) {
        Ok(())
    } else {
        Err(AssetError::WrongAuthority)
    }
}

/// Require that at least one transaction signer is the registered civic
/// evidence anchor authority.
pub fn require_registered_civic_evidence_anchor_signer(
    ledger: &NativeAssetLedger,
    signer_public_keys: &[&[u8]],
) -> Result<(), AssetError> {
    let registered = ledger
        .civic_evidence_anchor_authorities
        .get(SKYREY_CIVIC_EVIDENCE_ANCHOR_ISSUER_TESTNET)
        .ok_or(AssetError::UnauthorizedCivicEvidenceAnchor)?;
    if signer_public_keys.contains(&registered.as_slice()) {
        Ok(())
    } else {
        Err(AssetError::UnauthorizedCivicEvidenceAnchor)
    }
}
