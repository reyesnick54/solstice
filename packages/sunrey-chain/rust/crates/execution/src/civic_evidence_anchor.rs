//! Civic `EvidenceAnchor` authority check (SkyRey Wave 4 / F1).
//!
//! Civic integrity batches use schema ids under `sunrey.civic_integrity.` (and
//! Claim Engine proposal batches under `cip.claim_proposal_batch.`). They must
//! be signed by the civic evidence anchor authority whose **public key** is
//! registered in the native-asset ledger at genesis
//! (`sunrey_native_assets::install_network_authorities`).
//!
//! The descriptor `key_id` is only a label and is never trusted: admission
//! verifies each descriptor signature against its `public_key`, and this check
//! compares that public key with the registered one. Networks without a
//! registered authority reject every civic anchor (fail closed). The registry
//! lives in the canonical native-asset ledger, so `System/SET_OBJECT` cannot
//! write it.

use sunrey_protocol::{RejectReason, SignatureDescriptor};
use sunrey_state::ChainView;

/// Informational label used by tooling for the civic anchor signer. Not an authority.
pub const TESTNET_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_KEY_ID: &str = "civic-testnet-evidence-anchor-v1";

pub fn civic_evidence_schema_requires_registered_authority(schema_id: &str) -> bool {
    schema_id.starts_with("sunrey.civic_integrity.")
        || schema_id.starts_with("cip.claim_proposal_batch.")
}

/// True when a transaction signer's public key is the registered civic
/// evidence anchor authority key.
pub fn tx_has_registered_civic_evidence_anchor_authority(
    view: &ChainView,
    auth: &[SignatureDescriptor],
) -> Result<bool, RejectReason> {
    let ledger = crate::load_assets(view)?;
    let signers: Vec<&[u8]> = auth.iter().map(|row| row.public_key.as_slice()).collect();
    Ok(sunrey_native_assets::require_registered_civic_evidence_anchor_signer(&ledger, &signers)
        .is_ok())
}
