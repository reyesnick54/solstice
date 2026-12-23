//! On-chain blind voucher redemption (`NATIVE_ASSET_REDEEM_VOUCHER`, testnet only).

use sunrey_protocol::{decode_string, decode_u64, encode_string, encode_u64};

use crate::apply::ApplyContext;
use crate::error::AssetError;
use crate::policy::AssetPolicy;
use crate::registry::NativeAssetId;
use crate::state::NativeAssetLedger;
use crate::transaction::NativeAssetOp;
use crate::voucher_pool::{self, voucher_pool_account};
use crate::voucher_signature::verify_voucher_redemption_signature;

pub const REDEEM_VOUCHER_PAYLOAD_TAG: &str = "NativeAssetRedeemVoucherV1";
pub const REDEEM_VOUCHER_TX_VERSION: u32 = 1;
pub const NATIVE_ASSET_REDEEM_VOUCHER_OP: &str = "NATIVE_ASSET_REDEEM_VOUCHER";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RedeemVoucherPayload {
    pub version: u32,
    pub epoch: u64,
    pub denomination_minor: u128,
    pub serial_digest: [u8; 32],
    pub signature_hex: String,
    pub recipient: String,
}

impl RedeemVoucherPayload {
    pub fn encode(&self) -> Vec<u8> {
        let mut out = Vec::new();
        encode_string(&mut out, REDEEM_VOUCHER_PAYLOAD_TAG);
        sunrey_protocol::encode_u32(&mut out, self.version);
        encode_string(&mut out, NATIVE_ASSET_REDEEM_VOUCHER_OP);
        encode_u64(&mut out, self.epoch);
        sunrey_protocol::encode_u128(&mut out, self.denomination_minor);
        sunrey_protocol::encode_bytes(&mut out, &self.serial_digest);
        encode_string(&mut out, &self.signature_hex);
        encode_string(&mut out, &self.recipient);
        out
    }

    pub fn decode(bytes: &[u8]) -> Result<Self, AssetError> {
        let mut input = bytes;
        let tag = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if tag != REDEEM_VOUCHER_PAYLOAD_TAG {
            return Err(AssetError::SchemaInvalid);
        }
        let version = sunrey_protocol::decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if version != REDEEM_VOUCHER_TX_VERSION {
            return Err(AssetError::SchemaInvalid);
        }
        let op = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if op != NATIVE_ASSET_REDEEM_VOUCHER_OP {
            return Err(AssetError::SchemaInvalid);
        }
        let epoch = decode_u64(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let denomination_minor =
            sunrey_protocol::decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let serial_bytes =
            sunrey_protocol::decode_bytes(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if serial_bytes.len() != 32 {
            return Err(AssetError::SchemaInvalid);
        }
        let mut serial_digest = [0u8; 32];
        serial_digest.copy_from_slice(&serial_bytes);
        let signature_hex =
            decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let recipient = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if !input.is_empty() {
            return Err(AssetError::SchemaInvalid);
        }
        Ok(Self {
            version,
            epoch,
            denomination_minor,
            serial_digest,
            signature_hex,
            recipient,
        })
    }

    pub fn looks_like(bytes: &[u8]) -> bool {
        let mut input = bytes;
        decode_string(&mut input)
            .ok()
            .is_some_and(|tag| tag == REDEEM_VOUCHER_PAYLOAD_TAG)
    }
}

pub fn mainnet_rejects_redeem_voucher(network_id: &str, production_network_enabled: bool) -> bool {
    production_network_enabled
        || network_id.contains("mainnet")
        || !crate::emit_epoch::skyrey_network_allows_emission(network_id, false)
}

pub fn apply_redeem_voucher(
    ledger: &mut NativeAssetLedger,
    payload: &RedeemVoucherPayload,
    ctx: &ApplyContext<'_>,
) -> Result<(), AssetError> {
    AssetPolicy::operation_available(NativeAssetOp::RedeemVoucher, ctx.protocol_version).require()?;
    if mainnet_rejects_redeem_voucher(ctx.network_id, ctx.production_network_enabled) {
        return Err(AssetError::PolicyDenied);
    }
    ledger.release_expired_voucher_pools(ctx.height)?;
    let pool = ledger
        .skyrey_voucher_pool(payload.epoch)
        .ok_or(AssetError::StatefulInvalid)?;
    let settlement_root_hex = hex::encode(pool.settlement_root_digest);
    verify_voucher_redemption_signature(
        ledger,
        payload.denomination_minor,
        &settlement_root_hex,
        &payload.serial_digest,
        &payload.signature_hex,
    )?;
    if payload.recipient.is_empty() || payload.recipient.starts_with("subj_") {
        return Err(AssetError::StatelessInvalid);
    }
    ledger.redeem_from_voucher_pool(
        payload.epoch,
        payload.serial_digest,
        payload.denomination_minor,
        &payload.recipient,
        ctx.height,
    )?;
    ledger.reconcile_all()?;
    Ok(())
}

pub fn pool_account_for_epoch(epoch: u64) -> String {
    voucher_pool_account(epoch)
}

pub fn blind_voucher_sentinel_root() -> [u8; 32] {
    voucher_pool::blind_voucher_distribution_root_sentinel()
}