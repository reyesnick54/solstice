//! SkyRey work-indexed epoch emission (`EMIT_EPOCH`). Wave 1: integer
//! allocations from an authorized distribution artifact only.

use serde::{Deserialize, Serialize};

use crate::authority::ECONOMIC_UNIT_LABEL_DEVELOPMENT;
use crate::crypto_policy::AssetCrypto;
use crate::error::AssetError;
use crate::issuance::{
    verify_common, IssuanceAuthorization, IssuanceVerifyCtx, SKYREY_EMIT_EPOCH_POLICY,
    SKYREY_EPOCH_ISSUER,
};
use crate::quantity::AssetQuantity;
use crate::registry::{NativeAssetId, NativeAssetNetworkProfile};
use crate::state::{AssetIssuanceRecord, NativeAssetLedger};
use crate::transaction::{NativeAssetOp, NativeAssetPayload};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct EpochAllocation {
    pub recipient: String,
    pub quantity: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct EmitEpochDistribution {
    pub epoch_id: String,
    pub allocations: Vec<EpochAllocation>,
}

impl EmitEpochDistribution {
    pub fn parse_json(bytes: &[u8]) -> Result<Self, AssetError> {
        serde_json::from_slice(bytes).map_err(|_| AssetError::SchemaInvalid)
    }

    pub fn total_quantity(&self) -> Result<u128, AssetError> {
        let mut sum = 0u128;
        for row in &self.allocations {
            if row.recipient.is_empty() {
                return Err(AssetError::SchemaInvalid);
            }
            let qty: u128 = row.quantity.parse().map_err(|_| AssetError::SchemaInvalid)?;
            if qty == 0 {
                return Err(AssetError::QuantityZero);
            }
            sum = sum.checked_add(qty).ok_or(AssetError::Overflow)?;
        }
        if sum == 0 {
            return Err(AssetError::QuantityZero);
        }
        Ok(sum)
    }
}

pub fn emit_epoch_permitted(network_id: &str, production_network_enabled: bool) -> bool {
    if production_network_enabled {
        return false;
    }
    network_id.contains("dev")
        || network_id.contains("simulation")
        || network_id.contains("testnet")
}

pub fn require_emit_epoch_environment(
    network_id: &str,
    production_network_enabled: bool,
) -> Result<(), AssetError> {
    if emit_epoch_permitted(network_id, production_network_enabled) {
        Ok(())
    } else {
        Err(AssetError::PolicyDenied)
    }
}

pub fn profile_from_network_id(network_id: &str) -> NativeAssetNetworkProfile {
    if network_id.contains("mainnet") {
        NativeAssetNetworkProfile::Mainnet
    } else if network_id.contains("testnet") {
        NativeAssetNetworkProfile::Testnet
    } else {
        NativeAssetNetworkProfile::Development
    }
}

#[allow(clippy::too_many_arguments)]
pub fn apply_emit_epoch(
    ledger: &mut NativeAssetLedger,
    payload: &NativeAssetPayload,
    distribution: &EmitEpochDistribution,
    auth: &IssuanceAuthorization,
    crypto: &dyn AssetCrypto,
    policy: &crate::crypto_policy::CryptoPolicy,
    height: u64,
    network_id: &str,
    chain_id: &str,
    production_network_enabled: bool,
) -> Result<(), AssetError> {
    require_emit_epoch_environment(network_id, production_network_enabled)?;
    if payload.op != NativeAssetOp::EmitEpoch || payload.asset_id != NativeAssetId::SkyReyCoin {
        return Err(AssetError::SchemaInvalid);
    }
    if distribution.epoch_id != payload.proof_reference
        || distribution.epoch_id != auth.proof_reference
    {
        return Err(AssetError::UnauthorizedIssuance);
    }
    let total = distribution.total_quantity()?;
    if payload.quantity != total || auth.quantity != total {
        return Err(AssetError::UnauthorizedIssuance);
    }
    let ctx = IssuanceVerifyCtx { crypto, policy, height, network_id, chain_id };
    verify_common(auth, &ctx)?;
    if auth.asset_id != NativeAssetId::SkyReyCoin
        || auth.issuance_policy != SKYREY_EMIT_EPOCH_POLICY
        || auth.issuer != SKYREY_EPOCH_ISSUER
    {
        return Err(AssetError::UnauthorizedIssuance);
    }
    if ledger.used_authorizations.contains_key(&auth.authorization_id) {
        return Err(AssetError::IssuanceReplay);
    }
    let record_root = format!("emit-{}", auth.authorization_id);
    ledger.used_authorizations.insert(auth.authorization_id.clone(), record_root.clone());
    for row in &distribution.allocations {
        let qty = row.quantity.parse::<u128>().map_err(|_| AssetError::SchemaInvalid)?;
        AssetQuantity::new(NativeAssetId::SkyReyCoin, qty)?;
        let mut supply = ledger.supply(NativeAssetId::SkyReyCoin);
        supply.issued = supply.issued.checked_add(qty).ok_or(AssetError::Overflow)?;
        supply.circulating = supply.circulating.checked_add(qty).ok_or(AssetError::Overflow)?;
        ledger.supplies.insert(NativeAssetId::SkyReyCoin, supply);
        ledger.credit_available(&row.recipient, NativeAssetId::SkyReyCoin, qty)?;
        ledger.issuances.insert(
            format!("{record_root}-{}", row.recipient),
            AssetIssuanceRecord {
                record_id: format!("iss-{record_root}-{}", row.recipient),
                authorization_id: auth.authorization_id.clone(),
                asset_id: NativeAssetId::SkyReyCoin,
                recipient: row.recipient.clone(),
                quantity: qty,
                height,
                issuer: auth.issuer.clone(),
                economic_unit_label: ECONOMIC_UNIT_LABEL_DEVELOPMENT.to_string(),
            },
        );
    }
    Ok(())
}

pub fn emit_epoch_payload(
    distribution_json: &str,
    authorization_id: &str,
) -> Result<NativeAssetPayload, AssetError> {
    let distribution = EmitEpochDistribution::parse_json(distribution_json.as_bytes())?;
    let total = distribution.total_quantity()?;
    Ok(NativeAssetPayload {
        version: crate::transaction::NATIVE_ASSET_TX_VERSION,
        op: NativeAssetOp::EmitEpoch,
        actor_id: SKYREY_EPOCH_ISSUER.to_string(),
        asset_id: NativeAssetId::SkyReyCoin,
        quantity: total,
        counterparty: distribution_json.to_string(),
        lock_id: String::new(),
        lock_purpose: None,
        expiration_height: None,
        authorized_releaser: String::new(),
        authorization_id: authorization_id.to_string(),
        issuance_policy: SKYREY_EMIT_EPOCH_POLICY.to_string(),
        proof_reference: distribution.epoch_id.clone(),
        economic_unit_label: ECONOMIC_UNIT_LABEL_DEVELOPMENT.to_string(),
    })
}
