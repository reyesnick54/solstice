//! On-chain blind voucher redemption (`NATIVE_ASSET_REDEEM_VOUCHER`, testnet only).

use sunrey_protocol::{decode_string, decode_u64, encode_string, encode_u64};

use crate::apply::ApplyContext;
use crate::error::AssetError;
use crate::policy::AssetPolicy;
use crate::state::NativeAssetLedger;
use crate::transaction::NativeAssetOp;
use crate::voucher_pool::{self, voucher_pool_account};
use crate::voucher_signature::{verify_voucher_redemption, VoucherRedemptionProof};

/// V1 (a fixed-seed SHA-256 "signature") was forgeable and is no longer accepted.
pub const REDEEM_VOUCHER_PAYLOAD_TAG: &str = "NativeAssetRedeemVoucherV2";
pub const REDEEM_VOUCHER_TX_VERSION: u32 = 2;
pub const NATIVE_ASSET_REDEEM_VOUCHER_OP: &str = "NATIVE_ASSET_REDEEM_VOUCHER";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RedeemVoucherPayload {
    pub version: u32,
    pub epoch: u64,
    pub denomination_minor: u128,
    /// RFC 9474 prepared message (32-byte randomizer ‖ voucher message).
    pub prepared: Vec<u8>,
    /// Finalized RSASSA-PSS (SHA-384) signature over `prepared`.
    pub signature: Vec<u8>,
    /// SubjectPublicKeyInfo DER of the epoch voucher key for this denomination.
    pub voucher_key_spki_der: Vec<u8>,
    /// Settlement-authority signature over `voucher_key_certificate_message(epoch, denomination, spki)`.
    pub key_certificate_signature: Vec<u8>,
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
        sunrey_protocol::encode_bytes(&mut out, &self.prepared);
        sunrey_protocol::encode_bytes(&mut out, &self.signature);
        sunrey_protocol::encode_bytes(&mut out, &self.voucher_key_spki_der);
        sunrey_protocol::encode_bytes(&mut out, &self.key_certificate_signature);
        encode_string(&mut out, &self.recipient);
        out
    }

    pub fn decode(bytes: &[u8]) -> Result<Self, AssetError> {
        let mut input = bytes;
        let tag = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if tag != REDEEM_VOUCHER_PAYLOAD_TAG {
            return Err(AssetError::SchemaInvalid);
        }
        let version =
            sunrey_protocol::decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)?;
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
        let prepared =
            sunrey_protocol::decode_bytes(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let signature =
            sunrey_protocol::decode_bytes(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let voucher_key_spki_der =
            sunrey_protocol::decode_bytes(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let key_certificate_signature =
            sunrey_protocol::decode_bytes(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let recipient = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if !input.is_empty() {
            return Err(AssetError::SchemaInvalid);
        }
        Ok(Self {
            version,
            epoch,
            denomination_minor,
            prepared,
            signature,
            voucher_key_spki_der,
            key_certificate_signature,
            recipient,
        })
    }

    pub fn looks_like(bytes: &[u8]) -> bool {
        let mut input = bytes;
        decode_string(&mut input).ok().is_some_and(|tag| {
            tag == REDEEM_VOUCHER_PAYLOAD_TAG || tag == "NativeAssetRedeemVoucherV1"
        })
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
    AssetPolicy::operation_available(NativeAssetOp::RedeemVoucher, ctx.protocol_version)
        .require()?;
    if mainnet_rejects_redeem_voucher(ctx.network_id, ctx.production_network_enabled) {
        return Err(AssetError::PolicyDenied);
    }
    ledger.release_expired_voucher_pools(ctx.height)?;
    ledger.skyrey_voucher_pool(payload.epoch).ok_or(AssetError::StatefulInvalid)?;
    let serial_digest = verify_voucher_redemption(
        ledger,
        ctx.crypto,
        &VoucherRedemptionProof {
            epoch: payload.epoch,
            denomination_minor: payload.denomination_minor,
            prepared: &payload.prepared,
            signature: &payload.signature,
            voucher_key_spki_der: &payload.voucher_key_spki_der,
            key_certificate_signature: &payload.key_certificate_signature,
        },
    )?;
    if payload.recipient.is_empty() || payload.recipient.starts_with("subj_") {
        return Err(AssetError::StatelessInvalid);
    }
    ledger.redeem_from_voucher_pool(
        payload.epoch,
        serial_digest,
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
