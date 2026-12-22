//! Civic evidence batch anchoring authority (Wave 4 F1 / CIP L5).
//!
//! `sunrey.civic_integrity.evidence_batch.v1` anchors require a signed
//! [`IssuanceAuthorization`] from a registered relayer on emission-enabled networks.

use crate::error::AssetError;
use crate::issuance::{verify_common, IssuanceAuthorization, IssuanceVerifyCtx};
use crate::registry::NativeAssetId;
use crate::state::NativeAssetLedger;

pub const SKYREY_CIVIC_EVIDENCE_ANCHOR_ISSUER_TESTNET: &str =
    "skyrey.civic.evidence.anchor.authority.testnet";
pub const SKYREY_CIVIC_EVIDENCE_ANCHOR_SCHEMA: &str = "sunrey.civic_integrity.evidence_batch.v1";
pub const SKYREY_CIVIC_EVIDENCE_ANCHOR_POLICY: &str = "skyrey.issuance.civic_evidence_anchor.v1";

pub fn civic_evidence_batch_requires_registered_authority(schema_id: &str) -> bool {
    schema_id == SKYREY_CIVIC_EVIDENCE_ANCHOR_SCHEMA
}

pub fn verify_civic_evidence_anchor_authorization(
    ledger: &NativeAssetLedger,
    vault_record_hash: &str,
    authorization: &IssuanceAuthorization,
    ctx: &IssuanceVerifyCtx<'_>,
) -> Result<(), AssetError> {
    ledger.require_civic_evidence_anchor_authority(
        &authorization.issuer,
        &authorization.public_key,
    )?;
    verify_common(authorization, ctx)?;
    if authorization.asset_id != NativeAssetId::SkyReyCoin {
        return Err(AssetError::UnauthorizedIssuance);
    }
    if authorization.issuance_policy != SKYREY_CIVIC_EVIDENCE_ANCHOR_POLICY {
        return Err(AssetError::UnauthorizedIssuance);
    }
    if authorization.quantity != 0 {
        return Err(AssetError::StatelessInvalid);
    }
    if authorization.proof_reference != vault_record_hash {
        return Err(AssetError::StatelessInvalid);
    }
    Ok(())
}
