//! SkyRey burn categories and protocol sink account (development / testnet only).

use crate::error::AssetError;
use crate::registry::NativeAssetId;
use crate::state::{NativeAssetLedger, SkyReyBurnCategory};
use crate::transaction::NativeAssetPayload;

/// Account that accumulates protocol sink burns (Integrity API fee share in later waves).
pub const SKYREY_PROTOCOL_SINK_ACCOUNT: &str = "skyrey.protocol.sink";

/// Wire: `proof_reference` carries the burn category for SkyRey burns.
pub fn parse_skyrey_burn_category(
    payload: &NativeAssetPayload,
) -> Result<SkyReyBurnCategory, AssetError> {
    if payload.asset_id != NativeAssetId::SkyReyCoin {
        return Err(AssetError::StatelessInvalid);
    }
    let raw = payload.proof_reference.trim();
    if raw.is_empty() {
        return Err(AssetError::StatelessInvalid);
    }
    SkyReyBurnCategory::parse(raw)
}

pub fn validate_skyrey_burn(
    ledger: &NativeAssetLedger,
    payload: &NativeAssetPayload,
    network_id: &str,
    production_network_enabled: bool,
) -> Result<SkyReyBurnCategory, AssetError> {
    let category = parse_skyrey_burn_category(payload)?;
    if !crate::emit_epoch::skyrey_network_allows_emission(network_id, production_network_enabled) {
        return Err(AssetError::PolicyDenied);
    }
    match category {
        SkyReyBurnCategory::HolderBurn => Ok(category),
        SkyReyBurnCategory::Reversal => {
            if payload.authorization_id.trim().is_empty() {
                return Err(AssetError::UnauthorizedIssuance);
            }
            Ok(category)
        }
        SkyReyBurnCategory::ProtocolSink => {
            if payload.actor_id != SKYREY_PROTOCOL_SINK_ACCOUNT {
                return Err(AssetError::WrongAuthority);
            }
            if !ledger.registry.skyrey_active_in_registry() {
                return Err(AssetError::AssetInactive);
            }
            Ok(category)
        }
    }
}
