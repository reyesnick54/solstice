//! SkyRey epoch emission transaction payload (`NATIVE_ASSET_EMIT_EPOCH`).

use sunrey_protocol::{
    decode_string, decode_u32, decode_u64, encode_string, encode_u32, encode_u64,
};

use crate::distribution::{distribution_merkle_root, DistributionEntry};
use crate::error::AssetError;
use crate::registry::NativeAssetId;
use crate::skyrey_emission_schedule::{wise_parameter_set_for_epoch, SKYREY_TESTNET_V2_EPOCH_CAP};
use crate::skyrey_settlement::SettlementContribution;
use crate::wise::WiseParameterSet;

pub const EMIT_EPOCH_PAYLOAD_TAG: &str = "NativeAssetEmitEpochV1";
pub const EMIT_EPOCH_PAYLOAD_TAG_V2: &str = "NativeAssetEmitEpochV2";
pub const EMIT_EPOCH_PAYLOAD_TAG_V3: &str = "NativeAssetEmitEpochV3";
pub const EMIT_EPOCH_TX_VERSION: u32 = 1;
pub const EMIT_EPOCH_TX_VERSION_V2: u32 = 2;
pub const EMIT_EPOCH_TX_VERSION_V3: u32 = 3;
pub const SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION: &str = "skyrey.emission.params.development.v1";
pub const SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION_V2: &str =
    "skyrey.emission.params.development.v2";
/// Historical testnet parameter set (fixed cap); retained for replay only.
pub const SKYREY_TESTNET_PARAMETER_SET_VERSION: &str = "skyrey.emission.params.testnet.v2";
pub use crate::skyrey_emission_schedule::SKYREY_TESTNET_PARAMETER_SET_VERSION_V3;
/// S4 harness alias (same string as `SKYREY_TESTNET_PARAMETER_SET_VERSION_V3`).
pub const SKYREY_TESTNET_V3_PARAMETER_SET_VERSION: &str = SKYREY_TESTNET_PARAMETER_SET_VERSION_V3;
pub const SKYREY_CHALLENGE_WINDOW_DAYS: u64 = 14;
pub const SKYREY_TESTNET_BLOCK_INTERVAL_MS: u64 = 1_000;
pub const SKYREY_CHALLENGE_WINDOW_BLOCKS_TESTNET: u64 =
    SKYREY_CHALLENGE_WINDOW_DAYS * 24 * 60 * 60 * (1_000 / SKYREY_TESTNET_BLOCK_INTERVAL_MS);
/// Qualification / four-validator testnet profile (S4).
pub const SKYREY_TESTNET_V3_CHALLENGE_WINDOW_BLOCKS: u64 = 10;
pub const SKYREY_TESTNET_BLOCKS_PER_EPOCH_V3: u64 = 6;
pub const SKYREY_TESTNET_MAX_EPOCHS_V3: u64 = 520;
/// Fixed development epoch cap (scaled units, precision 6). Declining schedule is Wave 2.
pub const SKYREY_EPOCH_CAP_DEVELOPMENT: u128 = 10_000_000_000_000;
/// Legacy alias — epoch 1 cap equals v3 `cap_initial_minor`.
pub const SKYREY_TESTNET_EPOCH_CAP: u128 = SKYREY_TESTNET_V2_EPOCH_CAP;
pub const SKYREY_TESTNET_PHI_MINOR_PPM: u64 =
    crate::skyrey_emission_schedule::SKYREY_TESTNET_V3_PHI_MINOR_PPM;
pub const SKYREY_TESTNET_EMISSION_DELAY_BLOCKS: u64 =
    crate::skyrey_emission_schedule::SKYREY_TESTNET_V3_EMISSION_DELAY_BLOCKS;

/// # I1 compile-time guard (consensus `EMIT_EPOCH` payload)
///
/// ```compile_fail
/// use sunrey_native_assets::emit_epoch::EmitEpochPayload;
/// use sunrey_native_assets::registry::NativeAssetId;
/// let _ = EmitEpochPayload {
///     version: 2,
///     asset_id: NativeAssetId::SkyReyCoin,
///     epoch: 1,
///     settlement_root_digest: None,
///     emission_record_digest: [0u8; 32],
///     total_quantity: 1,
///     distribution_root: [0u8; 32],
///     distribution: vec![],
///     contributions: vec![],
///     parameter_set_version: String::new(),
///     civic_measure: 1u128,
/// };
/// ```
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EmitEpochPayload {
    pub version: u32,
    pub asset_id: NativeAssetId,
    pub epoch: u64,
    /// Present on v2 — header digest `sunrey/civic/settlement_root/v1`.
    pub settlement_root_digest: Option<[u8; 32]>,
    /// Present on v3 — `sunrey/civic/blind_voucher_issuance_manifest/v1` digest (counts only).
    pub voucher_issuance_manifest_digest: Option<[u8; 32]>,
    pub emission_record_digest: [u8; 32],
    pub total_quantity: u128,
    pub distribution_root: [u8; 32],
    pub distribution: Vec<DistributionEntry>,
    /// Full contribution list on v2 (must match anchored settlement).
    pub contributions: Vec<SettlementContribution>,
    pub parameter_set_version: String,
}

pub fn mainnet_rejects_emit_epoch_v3(network_id: &str, production_network_enabled: bool) -> bool {
    production_network_enabled
        || network_id.contains("mainnet")
        || !skyrey_network_allows_emission(network_id, false)
}

pub fn is_skyrey_testnet_emission_parameter_set(parameter_set_version: &str) -> bool {
    crate::skyrey_emission_schedule::is_skyrey_testnet_emission_parameter_set(parameter_set_version)
}

pub fn wise_parameter_set(
    parameter_set_version: &str,
    epoch: u64,
) -> Result<WiseParameterSet, AssetError> {
    if is_skyrey_testnet_emission_parameter_set(parameter_set_version) {
        let mut params = wise_parameter_set_for_epoch(parameter_set_version, epoch)?;
        let (challenge_window_blocks, blocks_per_epoch) = match parameter_set_version {
            SKYREY_TESTNET_PARAMETER_SET_VERSION => (SKYREY_CHALLENGE_WINDOW_BLOCKS_TESTNET, 0),
            SKYREY_TESTNET_PARAMETER_SET_VERSION_V3 => {
                (SKYREY_TESTNET_V3_CHALLENGE_WINDOW_BLOCKS, SKYREY_TESTNET_BLOCKS_PER_EPOCH_V3)
            }
            _ => return Err(AssetError::UnauthorizedIssuance),
        };
        params.challenge_window_blocks = challenge_window_blocks;
        params.blocks_per_epoch = blocks_per_epoch;
        return Ok(params);
    }
    match parameter_set_version {
        SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION_V2 => Ok(WiseParameterSet {
            cap_e: SKYREY_EPOCH_CAP_DEVELOPMENT,
            phi_minor_ppm: SKYREY_TESTNET_PHI_MINOR_PPM,
            emission_delay_blocks: 0,
            challenge_window_blocks: SKYREY_CHALLENGE_WINDOW_BLOCKS_TESTNET,
            blocks_per_epoch: 0,
        }),
        SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION => Err(AssetError::UnauthorizedIssuance),
        _ => Err(AssetError::UnauthorizedIssuance),
    }
}

pub fn skyrey_testnet_parameter_sets() -> [&'static str; 2] {
    [SKYREY_TESTNET_PARAMETER_SET_VERSION, SKYREY_TESTNET_PARAMETER_SET_VERSION_V3]
}

pub use crate::skyrey_emission_schedule::{
    skyrey_testnet_cumulative_caps_through, skyrey_testnet_epoch_cap,
    SKYREY_TESTNET_ACTIVE_PARAMETER_SET_VERSION as SKYREY_TESTNET_PARAMETER_SET_VERSION_CURRENT,
};

pub fn skyrey_challenge_window_for_parameter_set(
    parameter_set_version: &str,
) -> Result<u64, AssetError> {
    Ok(wise_parameter_set(parameter_set_version, 1)?.challenge_window_blocks)
}

pub fn is_testnet_wise_parameter_set(parameter_set_version: &str) -> bool {
    is_skyrey_testnet_emission_parameter_set(parameter_set_version)
}

impl EmitEpochPayload {
    pub fn encode(&self) -> Vec<u8> {
        let (tag, version) = self.encode_tag_and_version();
        let mut out = Vec::new();
        encode_string(&mut out, tag);
        encode_u32(&mut out, version);
        encode_string(&mut out, "NATIVE_ASSET_EMIT_EPOCH");
        encode_string(&mut out, self.asset_id.as_str());
        encode_u64(&mut out, self.epoch);
        if self.version >= EMIT_EPOCH_TX_VERSION_V2 {
            sunrey_protocol::encode_bytes(
                &mut out,
                self.settlement_root_digest.as_ref().expect("v2 settlement root"),
            );
        }
        if self.version >= EMIT_EPOCH_TX_VERSION_V3 {
            sunrey_protocol::encode_bytes(
                &mut out,
                self.voucher_issuance_manifest_digest
                    .as_ref()
                    .expect("v3 voucher manifest digest"),
            );
        }
        sunrey_protocol::encode_bytes(&mut out, &self.emission_record_digest);
        if self.version >= EMIT_EPOCH_TX_VERSION_V2 {
            encode_u32(&mut out, self.contributions.len() as u32);
            for entry in &self.contributions {
                encode_string(&mut out, &entry.epoch_pseudonym);
                sunrey_protocol::encode_u128(&mut out, entry.delta_r_minor);
            }
        }
        sunrey_protocol::encode_u128(&mut out, self.total_quantity);
        sunrey_protocol::encode_bytes(&mut out, &self.distribution_root);
        encode_u32(&mut out, self.distribution.len() as u32);
        for entry in &self.distribution {
            encode_string(&mut out, &entry.recipient);
            sunrey_protocol::encode_u128(&mut out, entry.quantity);
        }
        encode_string(&mut out, &self.parameter_set_version);
        out
    }

    pub fn decode(bytes: &[u8]) -> Result<Self, AssetError> {
        let (payload, rest) = Self::decode_prefix(bytes)?;
        if !rest.is_empty() {
            return Err(AssetError::SchemaInvalid);
        }
        Ok(payload)
    }

    pub fn decode_prefix(bytes: &[u8]) -> Result<(Self, &[u8]), AssetError> {
        let mut input = bytes;
        let tag = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if tag != EMIT_EPOCH_PAYLOAD_TAG
            && tag != EMIT_EPOCH_PAYLOAD_TAG_V2
            && tag != EMIT_EPOCH_PAYLOAD_TAG_V3
        {
            return Err(AssetError::SchemaInvalid);
        }
        let version = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if tag == EMIT_EPOCH_PAYLOAD_TAG && version != EMIT_EPOCH_TX_VERSION {
            return Err(AssetError::SchemaInvalid);
        }
        if tag == EMIT_EPOCH_PAYLOAD_TAG_V2 && version != EMIT_EPOCH_TX_VERSION_V2 {
            return Err(AssetError::SchemaInvalid);
        }
        if tag == EMIT_EPOCH_PAYLOAD_TAG_V3 && version != EMIT_EPOCH_TX_VERSION_V3 {
            return Err(AssetError::SchemaInvalid);
        }
        let op = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if op != "NATIVE_ASSET_EMIT_EPOCH" {
            return Err(AssetError::SchemaInvalid);
        }
        let asset_id = NativeAssetId::parse(
            &decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?,
        )?;
        let epoch = decode_u64(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let settlement_root_digest = if version >= EMIT_EPOCH_TX_VERSION_V2 {
            Some(decode_digest32(&mut input)?)
        } else {
            None
        };
        let voucher_issuance_manifest_digest = if version >= EMIT_EPOCH_TX_VERSION_V3 {
            Some(decode_digest32(&mut input)?)
        } else {
            None
        };
        let emission_record_digest = decode_digest32(&mut input)?;
        let contributions = if version >= EMIT_EPOCH_TX_VERSION_V2 {
            let count = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
            let mut contributions = Vec::with_capacity(count);
            for _ in 0..count {
                let epoch_pseudonym =
                    decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                let delta_r_minor = sunrey_protocol::decode_u128(&mut input)
                    .map_err(|_| AssetError::DecodeFailed)?;
                contributions.push(SettlementContribution { epoch_pseudonym, delta_r_minor });
            }
            contributions
        } else {
            Vec::new()
        };
        let total_quantity =
            sunrey_protocol::decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let distribution_root = decode_digest32(&mut input)?;
        let count = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
        let mut distribution = Vec::with_capacity(count);
        for _ in 0..count {
            let recipient = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            let quantity =
                sunrey_protocol::decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            distribution.push(DistributionEntry { recipient, quantity });
        }
        let parameter_set_version =
            decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        Ok((
            Self {
                version,
                asset_id,
                epoch,
                settlement_root_digest,
                voucher_issuance_manifest_digest,
                emission_record_digest,
                total_quantity,
                distribution_root,
                distribution,
                contributions,
                parameter_set_version,
            },
            input,
        ))
    }

    pub fn looks_like(bytes: &[u8]) -> bool {
        let mut input = bytes;
        decode_string(&mut input)
            .ok()
            .is_some_and(|tag| {
                tag == EMIT_EPOCH_PAYLOAD_TAG
                    || tag == EMIT_EPOCH_PAYLOAD_TAG_V2
                    || tag == EMIT_EPOCH_PAYLOAD_TAG_V3
            })
    }

    pub fn is_v2(&self) -> bool {
        self.version == EMIT_EPOCH_TX_VERSION_V2
    }

    pub fn is_v3(&self) -> bool {
        self.version == EMIT_EPOCH_TX_VERSION_V3
    }

    pub fn encode_tag_and_version(&self) -> (&'static str, u32) {
        if self.is_v3() {
            (EMIT_EPOCH_PAYLOAD_TAG_V3, EMIT_EPOCH_TX_VERSION_V3)
        } else if self.is_v2() {
            (EMIT_EPOCH_PAYLOAD_TAG_V2, EMIT_EPOCH_TX_VERSION_V2)
        } else {
            (EMIT_EPOCH_PAYLOAD_TAG, EMIT_EPOCH_TX_VERSION)
        }
    }

    pub fn recomputed_distribution_root(&self) -> Result<[u8; 32], AssetError> {
        distribution_merkle_root(&self.distribution)
    }
}

fn decode_digest32(input: &mut &[u8]) -> Result<[u8; 32], AssetError> {
    let bytes = sunrey_protocol::decode_bytes(input).map_err(|_| AssetError::DecodeFailed)?;
    if bytes.len() != 32 {
        return Err(AssetError::SchemaInvalid);
    }
    let mut out = [0u8; 32];
    out.copy_from_slice(&bytes);
    Ok(out)
}

pub fn skyrey_challenge_window_blocks(network_id: &str, production_network_enabled: bool) -> u64 {
    let _ = (network_id, production_network_enabled);
    SKYREY_CHALLENGE_WINDOW_BLOCKS_TESTNET
}

pub fn skyrey_network_allows_emission(network_id: &str, production_network_enabled: bool) -> bool {
    if production_network_enabled {
        return false;
    }
    if network_id.contains("mainnet") {
        return false;
    }
    network_id.contains("local_dev")
        || network_id.contains("development")
        || network_id.contains("simulation")
        || network_id.contains("testnet")
}

/// Development / simulation emission parameter sets (`development.v1` / `development.v2`).
pub fn skyrey_network_allows_development_parameter_sets(network_id: &str) -> bool {
    skyrey_network_allows_v1_arbitrary_emit(network_id)
}

/// Wave 1 arbitrary-total emission — development / simulation profiles only.
pub fn skyrey_network_allows_v1_arbitrary_emit(network_id: &str) -> bool {
    if network_id.contains("mainnet") || network_id.contains("testnet") {
        return false;
    }
    network_id.contains("local_dev")
        || network_id.contains("development")
        || network_id.contains("simulation")
}

pub fn is_skyrey_development_parameter_set(parameter_set_version: &str) -> bool {
    parameter_set_version == SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION
        || parameter_set_version == SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION_V2
}
