//! SkyRey `EMIT_EPOCH` wire payload version 2 (settlement-bound WISE).

/// # I1 compile-time guard
///
/// ```compile_fail
/// use sunrey_native_assets::emission::EmitEpochV2Payload;
/// let _ = EmitEpochV2Payload {
///     version: sunrey_native_assets::emission::EMIT_EPOCH_TX_VERSION_V2,
///     asset_id: sunrey_native_assets::registry::NativeAssetId::SkyReyCoin,
///     epoch: 1,
///     emission_record_digest: [0u8; 32],
///     civic_settlement_root_digest: [0u8; 32],
///     total_quantity: 1,
///     distribution_root: [0u8; 32],
///     parameter_set_version: String::new(),
///     country_rank: 1u32,
/// };
/// ```
pub const EMIT_EPOCH_PAYLOAD_TAG_V2: &str = "NativeAssetEmitEpochV2";
pub const EMIT_EPOCH_TX_VERSION_V2: u32 = 2;

use crate::registry::NativeAssetId;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EmitEpochV2Payload {
    pub version: u32,
    pub asset_id: NativeAssetId,
    pub epoch: u64,
    pub emission_record_digest: [u8; 32],
    pub civic_settlement_root_digest: [u8; 32],
    pub total_quantity: u128,
    pub distribution_root: [u8; 32],
    pub parameter_set_version: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct AssertEmitEpochV2Payload;

impl AssertEmitEpochV2Payload {
    pub fn check(payload: &EmitEpochV2Payload) -> Result<(), &'static str> {
        if payload.version != EMIT_EPOCH_TX_VERSION_V2 {
            return Err("version");
        }
        if payload.asset_id != NativeAssetId::SkyReyCoin {
            return Err("asset");
        }
        if payload.total_quantity == 0 {
            return Err("quantity");
        }
        Ok(())
    }
}
