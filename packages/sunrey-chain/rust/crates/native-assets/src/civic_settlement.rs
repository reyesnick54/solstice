//! SkyRey civic settlement reversal (`CIVIC_SETTLEMENT_REVERSAL`) during the challenge window.

use sunrey_protocol::{
    decode_string, decode_u32, decode_u64, encode_string, encode_u32, encode_u64,
};

use crate::distribution::DistributionEntry;
use crate::error::AssetError;
use crate::state::{
    DistributionReversalEvidence, NativeAssetLedger, SkyReyDistributionReversalRecord,
};

pub const CIVIC_SETTLEMENT_REVERSAL_TAG: &str = "CivicSettlementReversalV1";
pub const CIVIC_SETTLEMENT_REVERSAL_OP: &str = "CIVIC_SETTLEMENT_REVERSAL";
pub const CIVIC_SETTLEMENT_REVERSAL_TX_VERSION: u32 = 1;
pub const SKYREY_CIVIC_SETTLEMENT_ISSUER: &str = "skyrey.civic.settlement.authority.development";

/// # I1 compile-time guard (`CivicSettlementReversalV1` wire body)
///
/// ```compile_fail
/// use sunrey_native_assets::civic_settlement::CivicSettlementReversalPayload;
/// let _ = CivicSettlementReversalPayload {
///     version: 1,
///     reversal_id: String::new(),
///     epoch: 1,
///     reason_code: String::new(),
///     corrected_contributions: vec![],
///     settlement_authority: String::new(),
///     evidence_digest: [0u8; 32],
///     institution_rank: 1u32,
/// };
/// ```
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CivicSettlementReversalPayload {
    pub version: u32,
    pub reversal_id: String,
    pub epoch: u64,
    pub reason_code: String,
    pub corrected_contributions: Vec<DistributionEntry>,
    pub settlement_authority: String,
    pub evidence_digest: [u8; 32],
}

impl CivicSettlementReversalPayload {
    pub fn encode(&self) -> Vec<u8> {
        let mut out = Vec::new();
        encode_string(&mut out, CIVIC_SETTLEMENT_REVERSAL_TAG);
        encode_u32(&mut out, self.version);
        encode_string(&mut out, CIVIC_SETTLEMENT_REVERSAL_OP);
        encode_u64(&mut out, self.epoch);
        encode_string(&mut out, &self.reversal_id);
        encode_string(&mut out, &self.reason_code);
        encode_u32(&mut out, self.corrected_contributions.len() as u32);
        for entry in &self.corrected_contributions {
            encode_string(&mut out, &entry.recipient);
            sunrey_protocol::encode_u128(&mut out, entry.quantity);
        }
        encode_string(&mut out, &self.settlement_authority);
        sunrey_protocol::encode_bytes(&mut out, &self.evidence_digest);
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
        if tag != CIVIC_SETTLEMENT_REVERSAL_TAG {
            return Err(AssetError::SchemaInvalid);
        }
        let version = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if version != CIVIC_SETTLEMENT_REVERSAL_TX_VERSION {
            return Err(AssetError::SchemaInvalid);
        }
        let op = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if op != CIVIC_SETTLEMENT_REVERSAL_OP {
            return Err(AssetError::SchemaInvalid);
        }
        let epoch = decode_u64(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let reversal_id = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let reason_code = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let count = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
        let mut corrected_contributions = Vec::with_capacity(count);
        for _ in 0..count {
            let recipient = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            let quantity =
                sunrey_protocol::decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            corrected_contributions.push(DistributionEntry { recipient, quantity });
        }
        let settlement_authority =
            decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let evidence_bytes =
            sunrey_protocol::decode_bytes(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if evidence_bytes.len() != 32 {
            return Err(AssetError::SchemaInvalid);
        }
        let mut evidence_digest = [0u8; 32];
        evidence_digest.copy_from_slice(&evidence_bytes);
        Ok((
            Self {
                version,
                reversal_id,
                epoch,
                reason_code,
                corrected_contributions,
                settlement_authority,
                evidence_digest,
            },
            input,
        ))
    }

    pub fn looks_like(bytes: &[u8]) -> bool {
        let mut input = bytes;
        decode_string(&mut input).ok().is_some_and(|tag| tag == CIVIC_SETTLEMENT_REVERSAL_TAG)
    }
}

pub struct CivicSettlementApplyContext<'a> {
    pub height: u64,
    pub network_id: &'a str,
    pub production_network_enabled: bool,
}

pub fn apply_civic_settlement_reversal(
    ledger: &mut NativeAssetLedger,
    payload: &CivicSettlementReversalPayload,
    ctx: &CivicSettlementApplyContext<'_>,
) -> Result<(), AssetError> {
    use crate::emit_epoch::skyrey_network_allows_emission;

    if payload.settlement_authority != SKYREY_CIVIC_SETTLEMENT_ISSUER {
        return Err(AssetError::UnauthorizedCivicSettlement);
    }
    if !skyrey_network_allows_emission(ctx.network_id, ctx.production_network_enabled) {
        return Err(AssetError::PolicyDenied);
    }
    if payload.reversal_id.is_empty() || payload.reason_code.is_empty() {
        return Err(AssetError::StatelessInvalid);
    }
    if payload.evidence_digest.iter().all(|b| *b == 0) {
        return Err(AssetError::StatelessInvalid);
    }
    if ledger.skyrey_distribution_reversals.contains_key(&payload.reversal_id) {
        return Err(AssetError::ReversalReplay);
    }
    let issuance = ledger
        .skyrey_epoch_issuances
        .get(&payload.epoch)
        .cloned()
        .ok_or(AssetError::StatefulInvalid)?;
    if issuance.parameter_set_version
        != crate::emit_epoch::SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION_V2
    {
        return Err(AssetError::StatefulInvalid);
    }
    let release_height = issuance
        .height
        .checked_add(crate::emit_epoch::skyrey_challenge_window_blocks(
            ctx.network_id,
            ctx.production_network_enabled,
        ))
        .ok_or(AssetError::Overflow)?;
    if ctx.height >= release_height {
        return Err(AssetError::ReversalWindowClosed);
    }
    ledger.release_mature_challenge_holds(ctx.height)?;

    let mut seen = std::collections::BTreeSet::new();
    let mut burns_total = 0u128;
    for entry in &payload.corrected_contributions {
        if entry.recipient.is_empty() || entry.quantity == 0 {
            return Err(AssetError::StatelessInvalid);
        }
        if !seen.insert(entry.recipient.clone()) {
            return Err(AssetError::StatelessInvalid);
        }
        let burn_amount = ledger.burn_challenge_hold_remainder(
            payload.epoch,
            &entry.recipient,
            entry.quantity,
            ctx.height,
        )?;
        burns_total = burns_total.checked_add(burn_amount).ok_or(AssetError::Overflow)?;
    }

    let evidence = DistributionReversalEvidence {
        reversal_id: payload.reversal_id.clone(),
        epoch: payload.epoch,
        reason_code: payload.reason_code.clone(),
        evidence_digest: payload.evidence_digest,
        burns_total,
        height: ctx.height,
    };
    ledger.skyrey_reversal_evidence.insert(payload.reversal_id.clone(), evidence);
    ledger.skyrey_distribution_reversals.insert(
        payload.reversal_id.clone(),
        SkyReyDistributionReversalRecord {
            reversal_id: payload.reversal_id.clone(),
            epoch: payload.epoch,
            reason_code: payload.reason_code.clone(),
            burns_total,
            height: ctx.height,
            evidence_digest: payload.evidence_digest,
        },
    );
    ledger.reconcile_all()?;
    Ok(())
}
