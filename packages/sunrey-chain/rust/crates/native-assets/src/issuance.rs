use serde::{Deserialize, Serialize};
use sunrey_protocol::{decode_string, decode_u64, encode_string, encode_u64};

use crate::crypto_policy::{AssetCrypto, CryptoPolicy};
use crate::distribution::{distribution_merkle_root, validate_distribution};
use crate::emit_epoch::{
    mainnet_rejects_emit_epoch_v3, skyrey_network_allows_development_parameter_sets,
    skyrey_network_allows_emission, skyrey_network_allows_v1_arbitrary_emit, wise_parameter_set,
    EmitEpochPayload, EMIT_EPOCH_TX_VERSION, EMIT_EPOCH_TX_VERSION_V2, EMIT_EPOCH_TX_VERSION_V3,
    SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION, SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION_V2,
    SKYREY_EPOCH_CAP_DEVELOPMENT, SKYREY_TESTNET_MAX_EPOCHS_V3, SKYREY_TESTNET_PARAMETER_SET_VERSION,
    SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
};
use crate::redeem_voucher::blind_voucher_sentinel_root;
use crate::error::AssetError;
use crate::quantity::AssetQuantity;
use crate::registry::NativeAssetId;
use crate::skyrey_settlement::{
    aggregate_w_q32, contributions_merkle_root, settlement_distribution_root_digest,
    SkyReyAnchoredSettlement,
};
use crate::state::NativeAssetLedger;
use crate::wise::{wise_emission_total, wise_split_for_parameter_set};

pub const ISSUANCE_AUTH_TAG: &str = "IssuanceAuthorizationV1";
pub const SUNREY_ISSUANCE_POLICY: &str = "sunrey.issuance.sunrey_coin.v1";
pub const MOONREY_ISSUANCE_POLICY: &str = "sunrey.issuance.moonrey_coin.v1";
/// `EMIT_EPOCH` emission authority (ADR-0052); charged like other issuance authority txs.
pub const SKYREY_EMIT_EPOCH_ISSUANCE_POLICY: &str = "sunrey.issuance.skyrey_emit_epoch.v1";
pub const DEVELOPMENT_FAUCET_POLICY: &str = "sunrey.issuance.development_faucet.v1";
pub const DEV_FAUCET_ISSUER: &str = "dev.faucet.authority";
pub const SKYREY_EMIT_EPOCH_POLICY: &str = "skyrey.issuance.skyrey_coin.emit_epoch.v1";
pub const SKYREY_EPOCH_ISSUER: &str = "skyrey.civic.epoch.authority";
pub const SKYREY_CIVIC_SETTLEMENT_REVERSAL_POLICY: &str =
    "skyrey.issuance.civic_settlement_reversal.v2";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct IssuanceAuthorization {
    pub authorization_id: String,
    pub asset_id: NativeAssetId,
    pub recipient: String,
    pub quantity: u128,
    pub issuance_policy: String,
    pub proof_reference: String,
    pub governance_policy_reference: String,
    pub expiration_height: u64,
    pub issuer: String,
    pub suite_id: String,
    pub algorithm_id: String,
    pub public_key: Vec<u8>,
    pub signature: Vec<u8>,
    pub network_id: String,
    pub chain_id: String,
}

impl IssuanceAuthorization {
    pub fn unsigned_bytes(&self) -> Vec<u8> {
        let mut out = Vec::new();
        encode_string(&mut out, ISSUANCE_AUTH_TAG);
        encode_string(&mut out, &self.authorization_id);
        encode_string(&mut out, self.asset_id.as_str());
        encode_string(&mut out, &self.recipient);
        sunrey_protocol::encode_u128(&mut out, self.quantity);
        encode_string(&mut out, &self.issuance_policy);
        encode_string(&mut out, &self.proof_reference);
        encode_string(&mut out, &self.governance_policy_reference);
        encode_u64(&mut out, self.expiration_height);
        encode_string(&mut out, &self.issuer);
        encode_string(&mut out, &self.network_id);
        encode_string(&mut out, &self.chain_id);
        out
    }

    pub fn encode(&self) -> Vec<u8> {
        let mut out = self.unsigned_bytes();
        encode_string(&mut out, &self.suite_id);
        encode_string(&mut out, &self.algorithm_id);
        sunrey_protocol::encode_bytes(&mut out, &self.public_key);
        sunrey_protocol::encode_bytes(&mut out, &self.signature);
        out
    }

    pub fn decode(bytes: &[u8]) -> Result<Self, AssetError> {
        let mut input = bytes;
        let tag = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if tag != ISSUANCE_AUTH_TAG {
            return Err(AssetError::SchemaInvalid);
        }
        let authorization_id = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let asset_id = NativeAssetId::parse(
            &decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?,
        )?;
        let recipient = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let quantity =
            sunrey_protocol::decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let issuance_policy = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let proof_reference = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let governance_policy_reference =
            decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let expiration_height = decode_u64(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let issuer = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let network_id = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let chain_id = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let suite_id = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let algorithm_id = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let public_key =
            sunrey_protocol::decode_bytes(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let signature =
            sunrey_protocol::decode_bytes(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if !input.is_empty() {
            return Err(AssetError::SchemaInvalid);
        }
        Ok(Self {
            authorization_id,
            asset_id,
            recipient,
            quantity,
            issuance_policy,
            proof_reference,
            governance_policy_reference,
            expiration_height,
            issuer,
            suite_id,
            algorithm_id,
            public_key,
            signature,
            network_id,
            chain_id,
        })
    }

    pub fn quantity(&self) -> Result<AssetQuantity, AssetError> {
        AssetQuantity::new(self.asset_id, self.quantity)
    }
}

pub struct IssuanceVerifyCtx<'a> {
    pub crypto: &'a dyn AssetCrypto,
    pub policy: &'a CryptoPolicy,
    pub height: u64,
    pub network_id: &'a str,
    pub chain_id: &'a str,
}

/// Versioned SunRey native issuance-authority interface.
/// Does not replace the application human-information contribution model.
pub trait SunReyNativeIssuanceAuthority {
    fn verify(
        &self,
        authorization: &IssuanceAuthorization,
        ctx: &IssuanceVerifyCtx<'_>,
    ) -> Result<(), AssetError>;
}

/// MoonRey issuance requires a cryptographically verifiable economic
/// authorization artifact. Production economic logic is Chunk 44.
pub trait MoonReyIssuanceAuthorityPort {
    fn verify_economic_authorization(
        &self,
        authorization: &IssuanceAuthorization,
        artifact: &EconomicAuthorizationArtifact,
        ctx: &IssuanceVerifyCtx<'_>,
    ) -> Result<(), AssetError>;
}

/// SkyRey enters circulation only through verified epoch emission (I1: payload has no civic scores).
pub trait SkyReyEmissionAuthorityPort {
    fn verify_epoch_emission(
        &self,
        payload: &EmitEpochPayload,
        ledger: &NativeAssetLedger,
        network_id: &str,
        production_network_enabled: bool,
        current_height: u64,
    ) -> Result<(), AssetError>;
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct EconomicAuthorizationArtifact {
    pub artifact_id: String,
    pub schema_id: String,
    pub proof_reference: String,
    pub labeled_test: bool,
}

#[derive(Debug, Default, Clone)]
pub struct DevelopmentSunReyIssuanceAuthority;

impl SunReyNativeIssuanceAuthority for DevelopmentSunReyIssuanceAuthority {
    fn verify(
        &self,
        authorization: &IssuanceAuthorization,
        ctx: &IssuanceVerifyCtx<'_>,
    ) -> Result<(), AssetError> {
        verify_common(authorization, ctx)?;
        if authorization.asset_id != NativeAssetId::SunReyCoin {
            return Err(AssetError::UnauthorizedIssuance);
        }
        if authorization.issuance_policy != SUNREY_ISSUANCE_POLICY
            && authorization.issuance_policy != DEVELOPMENT_FAUCET_POLICY
        {
            return Err(AssetError::UnauthorizedIssuance);
        }
        Ok(())
    }
}

#[derive(Debug, Default, Clone)]
pub struct DevelopmentSkyReyEmissionAuthority;

impl SkyReyEmissionAuthorityPort for DevelopmentSkyReyEmissionAuthority {
    fn verify_epoch_emission(
        &self,
        payload: &EmitEpochPayload,
        ledger: &NativeAssetLedger,
        network_id: &str,
        production_network_enabled: bool,
        current_height: u64,
    ) -> Result<(), AssetError> {
        if payload.asset_id != NativeAssetId::SkyReyCoin {
            return Err(AssetError::WrongAsset);
        }
        if !skyrey_network_allows_emission(network_id, production_network_enabled) {
            return Err(AssetError::PolicyDenied);
        }
        if !ledger.registry.skyrey_active_in_registry() {
            return Err(AssetError::AssetInactive);
        }
        verify_epoch_order(payload, ledger)?;
        if !payload.is_v3() {
            let sum = validate_distribution(&payload.distribution)?;
            if sum != payload.total_quantity {
                return Err(AssetError::SupplyInconsistency);
            }
            let root = distribution_merkle_root(&payload.distribution)?;
            if root != payload.distribution_root {
                return Err(AssetError::StatelessInvalid);
            }
        } else if payload.distribution_root != blind_voucher_sentinel_root() {
            return Err(AssetError::StatelessInvalid);
        }
        if payload.emission_record_digest.iter().all(|b| *b == 0) {
            return Err(AssetError::StatelessInvalid);
        }
        match payload.version {
            EMIT_EPOCH_TX_VERSION => verify_emit_epoch_v1(payload, network_id),
            EMIT_EPOCH_TX_VERSION_V2 => {
                verify_emit_epoch_v2_router(payload, ledger, network_id, current_height)
            }
            EMIT_EPOCH_TX_VERSION_V3 => {
                verify_emit_epoch_v3(
                    payload,
                    ledger,
                    network_id,
                    current_height,
                    production_network_enabled,
                )
            }
            _ => Err(AssetError::SchemaInvalid),
        }
    }
}

fn verify_emit_epoch_v2_router(
    payload: &EmitEpochPayload,
    ledger: &NativeAssetLedger,
    network_id: &str,
    current_height: u64,
) -> Result<(), AssetError> {
    match payload.parameter_set_version.as_str() {
        SKYREY_TESTNET_PARAMETER_SET_VERSION | SKYREY_TESTNET_PARAMETER_SET_VERSION_V3 => {
            verify_emit_epoch_v2(payload, ledger, current_height)
        }
        SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION_V2 => {
            if !skyrey_network_allows_development_parameter_sets(network_id) {
                return Err(AssetError::UnauthorizedIssuance);
            }
            if payload.total_quantity > SKYREY_EPOCH_CAP_DEVELOPMENT {
                return Err(AssetError::UnauthorizedIssuance);
            }
            Ok(())
        }
        _ => Err(AssetError::UnauthorizedIssuance),
    }
}

fn verify_epoch_order(
    payload: &EmitEpochPayload,
    ledger: &NativeAssetLedger,
) -> Result<(), AssetError> {
    if payload.epoch <= ledger.skyrey_last_emitted_epoch {
        return Err(AssetError::IssuanceReplay);
    }
    let expected_epoch =
        ledger.skyrey_last_emitted_epoch.checked_add(1).ok_or(AssetError::Overflow)?;
    if payload.epoch != expected_epoch {
        return Err(AssetError::StatefulInvalid);
    }
    Ok(())
}

fn verify_emit_epoch_v1(payload: &EmitEpochPayload, network_id: &str) -> Result<(), AssetError> {
    if !skyrey_network_allows_v1_arbitrary_emit(network_id) {
        return Err(AssetError::PolicyDenied);
    }
    if payload.parameter_set_version != SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION {
        return Err(AssetError::UnauthorizedIssuance);
    }
    if payload.total_quantity > SKYREY_EPOCH_CAP_DEVELOPMENT {
        return Err(AssetError::UnauthorizedIssuance);
    }
    if payload.settlement_root_digest.is_some() || !payload.contributions.is_empty() {
        return Err(AssetError::SchemaInvalid);
    }
    Ok(())
}

fn verify_emit_epoch_v3(
    payload: &EmitEpochPayload,
    ledger: &NativeAssetLedger,
    network_id: &str,
    current_height: u64,
    production_network_enabled: bool,
) -> Result<(), AssetError> {
    if mainnet_rejects_emit_epoch_v3(network_id, production_network_enabled) {
        return Err(AssetError::PolicyDenied);
    }
    if payload.parameter_set_version != SKYREY_TESTNET_PARAMETER_SET_VERSION_V3 {
        return Err(AssetError::UnauthorizedIssuance);
    }
    verify_epoch_order(payload, ledger)?;
    if !payload.distribution.is_empty() {
        return Err(AssetError::StatelessInvalid);
    }
    let sentinel = blind_voucher_sentinel_root();
    if payload.distribution_root != sentinel {
        return Err(AssetError::StatelessInvalid);
    }
    let manifest = payload
        .voucher_issuance_manifest_digest
        .ok_or(AssetError::SchemaInvalid)?;
    if manifest == [0u8; 32] {
        return Err(AssetError::StatelessInvalid);
    }
  let settlement_root_digest = payload.settlement_root_digest.ok_or(AssetError::SchemaInvalid)?;
    let anchored: &crate::skyrey_settlement::SkyReyAnchoredSettlement =
        ledger.skyrey_settlements.get(&payload.epoch).ok_or(AssetError::UnauthorizedIssuance)?;
    let params = wise_parameter_set(&payload.parameter_set_version, payload.epoch)?;
    if current_height < anchored.anchor_height.saturating_add(params.emission_delay_blocks) {
        return Err(AssetError::StatefulInvalid);
    }
    if anchored.settlement_root_digest != settlement_root_digest {
        return Err(AssetError::StatelessInvalid);
    }
    if payload.contributions != anchored.contributions {
        return Err(AssetError::StatelessInvalid);
    }
    let w_q32 = aggregate_w_q32(&payload.contributions)?;
    if w_q32 != anchored.w_q32 {
        return Err(AssetError::StatelessInvalid);
    }
    let expected_total = crate::wise::wise_emission_total(w_q32, &params)?;
    if payload.total_quantity != expected_total {
        return Err(AssetError::UnauthorizedIssuance);
    }
    let _ = manifest;
    Ok(())
}

fn verify_emit_epoch_v2(
    payload: &EmitEpochPayload,
    ledger: &NativeAssetLedger,
    current_height: u64,
) -> Result<(), AssetError> {
    if !crate::emit_epoch::is_skyrey_testnet_emission_parameter_set(&payload.parameter_set_version)
    {
        return Err(AssetError::UnauthorizedIssuance);
    }
    if payload.parameter_set_version == SKYREY_TESTNET_PARAMETER_SET_VERSION_V3
        && payload.epoch > SKYREY_TESTNET_MAX_EPOCHS_V3
    {
        return Err(AssetError::UnauthorizedIssuance);
    }
    let params = wise_parameter_set(&payload.parameter_set_version, payload.epoch)?;
    let settlement_root_digest = payload.settlement_root_digest.ok_or(AssetError::SchemaInvalid)?;
    let anchored: &SkyReyAnchoredSettlement =
        ledger.skyrey_settlements.get(&payload.epoch).ok_or(AssetError::UnauthorizedIssuance)?;
    if current_height < anchored.anchor_height.saturating_add(params.emission_delay_blocks) {
        return Err(AssetError::StatefulInvalid);
    }
    if anchored.settlement_root_digest != settlement_root_digest {
        return Err(AssetError::StatelessInvalid);
    }
    if anchored.parameter_set_version != payload.parameter_set_version {
        return Err(AssetError::UnauthorizedIssuance);
    }
    if payload.contributions != anchored.contributions {
        return Err(AssetError::StatelessInvalid);
    }
    let contributions_root = contributions_merkle_root(&payload.contributions)?;
    if contributions_root != anchored.contributions_merkle_root {
        return Err(AssetError::StatelessInvalid);
    }
    let w_q32 = aggregate_w_q32(&payload.contributions)?;
    if w_q32 != anchored.w_q32 {
        return Err(AssetError::StatelessInvalid);
    }
    let expected_total = wise_emission_total(w_q32, &params)?;
    if payload.total_quantity != expected_total {
        return Err(AssetError::UnauthorizedIssuance);
    }
    let pairs: Vec<(String, u128)> = payload
        .contributions
        .iter()
        .map(|c| (c.epoch_pseudonym.clone(), c.delta_r_minor))
        .collect();
    let shares =
        wise_split_for_parameter_set(&payload.parameter_set_version, &pairs, expected_total)?;
    let share_pairs: Vec<(String, u128)> =
        shares.iter().map(|s| (s.epoch_pseudonym.clone(), s.quantity)).collect();
    let expected_distribution_root =
        settlement_distribution_root_digest(&anchored.mappings, &share_pairs)?;
    if expected_distribution_root != payload.distribution_root {
        return Err(AssetError::StatelessInvalid);
    }
    let mut by_address: std::collections::BTreeMap<String, u128> =
        std::collections::BTreeMap::new();
    for share in shares {
        let mapped = anchored
            .mappings
            .iter()
            .find(|m| m.epoch_pseudonym == share.epoch_pseudonym)
            .ok_or(AssetError::StatelessInvalid)?;
        let entry = by_address.entry(mapped.testnet_address.clone()).or_insert(0);
        *entry = entry.checked_add(share.quantity).ok_or(AssetError::Overflow)?;
    }
    if by_address.len() != payload.distribution.len() {
        return Err(AssetError::StatelessInvalid);
    }
    for entry in &payload.distribution {
        let expected = by_address.get(&entry.recipient).copied();
        if expected != Some(entry.quantity) {
            return Err(AssetError::StatelessInvalid);
        }
    }
    Ok(())
}

#[derive(Debug, Default, Clone)]
pub struct DevelopmentMoonReyIssuanceAuthority;

impl MoonReyIssuanceAuthorityPort for DevelopmentMoonReyIssuanceAuthority {
    fn verify_economic_authorization(
        &self,
        authorization: &IssuanceAuthorization,
        artifact: &EconomicAuthorizationArtifact,
        ctx: &IssuanceVerifyCtx<'_>,
    ) -> Result<(), AssetError> {
        verify_common(authorization, ctx)?;
        if authorization.asset_id != NativeAssetId::MoonReyCoin {
            return Err(AssetError::UnauthorizedIssuance);
        }
        if !artifact.labeled_test && authorization.issuance_policy != DEVELOPMENT_FAUCET_POLICY {
            return Err(AssetError::UnauthorizedIssuance);
        }
        if authorization.proof_reference != artifact.proof_reference {
            return Err(AssetError::UnauthorizedIssuance);
        }
        Ok(())
    }
}

pub(crate) fn verify_common(
    authorization: &IssuanceAuthorization,
    ctx: &IssuanceVerifyCtx<'_>,
) -> Result<(), AssetError> {
    if authorization.network_id != ctx.network_id {
        return Err(AssetError::WrongNetwork);
    }
    if authorization.chain_id != ctx.chain_id {
        return Err(AssetError::WrongChain);
    }
    if authorization.expiration_height != 0 && ctx.height > authorization.expiration_height {
        return Err(AssetError::AuthorizationExpired);
    }
    if authorization.quantity == 0 {
        return Err(AssetError::QuantityZero);
    }
    ctx.policy.matches(&authorization.suite_id, &authorization.algorithm_id)?;
    if authorization.suite_id != ctx.crypto.suite_id()
        || authorization.algorithm_id != ctx.crypto.algorithm_id()
    {
        return Err(AssetError::InvalidCryptoSuite);
    }
    ctx.crypto.verify(
        &authorization.public_key,
        &authorization.unsigned_bytes(),
        &authorization.signature,
    )
}
