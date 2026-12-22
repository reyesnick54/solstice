//! SkyRey civic settlement reversal (`CIVIC_SETTLEMENT_REVERSAL`) during the challenge window.
//!
//! V1: development `skyrey.emission.params.development.v2` — direct per-address corrected shares.
//! V2: testnet `skyrey.emission.params.testnet.v3` — corrected contribution list, WISE re-split,
//!     signed [`IssuanceAuthorization`] required.

use sunrey_protocol::{
    decode_string, decode_u32, decode_u64, encode_string, encode_u32, encode_u64,
};

use crate::distribution::DistributionEntry;
use crate::emit_epoch::{
    skyrey_network_allows_v1_arbitrary_emit, wise_parameter_set,
    SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION_V2, SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
};
use crate::error::AssetError;
use crate::issuance::{
    verify_common, IssuanceAuthorization, IssuanceVerifyCtx,
    SKYREY_CIVIC_SETTLEMENT_REVERSAL_POLICY,
};
use crate::registry::NativeAssetId;
use crate::skyrey_settlement::{aggregate_w_q32, SettlementContribution};
use crate::state::{
    DistributionReversalEvidence, NativeAssetLedger, SkyReyDistributionReversalRecord,
};
use crate::wise::{wise_emission_total, wise_split_for_parameter_set};

pub const CIVIC_SETTLEMENT_REVERSAL_TAG: &str = "CivicSettlementReversalV1";
pub const CIVIC_SETTLEMENT_REVERSAL_TAG_V2: &str = "CivicSettlementReversalV2";
pub const CIVIC_SETTLEMENT_REVERSAL_OP: &str = "CIVIC_SETTLEMENT_REVERSAL";
pub const CIVIC_SETTLEMENT_REVERSAL_TX_VERSION: u32 = 1;
pub const CIVIC_SETTLEMENT_REVERSAL_TX_VERSION_V2: u32 = 2;
pub const SKYREY_CIVIC_SETTLEMENT_ISSUER: &str = "skyrey.civic.settlement.authority.development";
pub const SKYREY_CIVIC_SETTLEMENT_ISSUER_TESTNET: &str =
    "skyrey.civic.settlement.authority.testnet";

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
    /// V1 — corrected per-recipient shares on development profiles.
    pub corrected_distribution: Vec<DistributionEntry>,
    /// V2 — corrected epoch pseudonym work list for WISE re-split on testnet v3.
    pub corrected_settlement_contributions: Vec<SettlementContribution>,
    /// V1 only.
    pub settlement_authority: String,
    pub evidence_digest: [u8; 32],
}

impl CivicSettlementReversalPayload {
    pub fn is_v2(&self) -> bool {
        self.version == CIVIC_SETTLEMENT_REVERSAL_TX_VERSION_V2
    }

    pub fn encode(&self) -> Vec<u8> {
        let mut out = self.encode_prefix();
        if !self.is_v2() {
            encode_string(&mut out, &self.settlement_authority);
        }
        sunrey_protocol::encode_bytes(&mut out, &self.evidence_digest);
        out
    }

    pub fn encode_prefix(&self) -> Vec<u8> {
        let (tag, version) = self.encode_tag_and_version();
        let mut out = Vec::new();
        encode_string(&mut out, tag);
        encode_u32(&mut out, version);
        encode_string(&mut out, CIVIC_SETTLEMENT_REVERSAL_OP);
        encode_u64(&mut out, self.epoch);
        encode_string(&mut out, &self.reversal_id);
        encode_string(&mut out, &self.reason_code);
        if self.is_v2() {
            encode_u32(&mut out, self.corrected_settlement_contributions.len() as u32);
            for entry in &self.corrected_settlement_contributions {
                encode_string(&mut out, &entry.epoch_pseudonym);
                sunrey_protocol::encode_u128(&mut out, entry.delta_r_minor);
            }
        } else {
            encode_u32(&mut out, self.corrected_distribution.len() as u32);
            for entry in &self.corrected_distribution {
                encode_string(&mut out, &entry.recipient);
                sunrey_protocol::encode_u128(&mut out, entry.quantity);
            }
        }
        out
    }

    pub fn decode(bytes: &[u8]) -> Result<Self, AssetError> {
        let (payload, rest) = Self::decode_tail(bytes)?;
        if !rest.is_empty() {
            return Err(AssetError::SchemaInvalid);
        }
        Ok(payload)
    }

    /// Payload plus trailing bytes (embedded `IssuanceAuthorization` for v2 reversals).
    pub fn decode_with_trailer(bytes: &[u8]) -> Result<(Self, &[u8]), AssetError> {
        Self::decode_tail(bytes)
    }

    fn decode_tail(bytes: &[u8]) -> Result<(Self, &[u8]), AssetError> {
        let (mut payload, rest) = Self::decode_prefix(bytes)?;
        if rest.is_empty() {
            return Err(AssetError::SchemaInvalid);
        }
        let mut input = rest;
        let settlement_authority = if payload.is_v2() {
            String::new()
        } else {
            decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?
        };
        let evidence_bytes =
            sunrey_protocol::decode_bytes(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if evidence_bytes.len() != 32 {
            return Err(AssetError::SchemaInvalid);
        }
        let mut evidence_digest = [0u8; 32];
        evidence_digest.copy_from_slice(&evidence_bytes);
        payload.settlement_authority = settlement_authority;
        payload.evidence_digest = evidence_digest;
        Ok((payload, input))
    }

    pub fn decode_prefix(bytes: &[u8]) -> Result<(Self, &[u8]), AssetError> {
        let mut input = bytes;
        let tag = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let (version, is_v2) = match tag.as_str() {
            CIVIC_SETTLEMENT_REVERSAL_TAG => (CIVIC_SETTLEMENT_REVERSAL_TX_VERSION, false),
            CIVIC_SETTLEMENT_REVERSAL_TAG_V2 => (CIVIC_SETTLEMENT_REVERSAL_TX_VERSION_V2, true),
            _ => return Err(AssetError::SchemaInvalid),
        };
        let decoded_version = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if decoded_version != version {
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
        let mut corrected_distribution = Vec::new();
        let mut corrected_settlement_contributions = Vec::new();
        if is_v2 {
            corrected_settlement_contributions = Vec::with_capacity(count);
            for _ in 0..count {
                let epoch_pseudonym =
                    decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                let delta_r_minor = sunrey_protocol::decode_u128(&mut input)
                    .map_err(|_| AssetError::DecodeFailed)?;
                corrected_settlement_contributions
                    .push(SettlementContribution { epoch_pseudonym, delta_r_minor });
            }
        } else {
            corrected_distribution = Vec::with_capacity(count);
            for _ in 0..count {
                let recipient = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                let quantity = sunrey_protocol::decode_u128(&mut input)
                    .map_err(|_| AssetError::DecodeFailed)?;
                corrected_distribution.push(DistributionEntry { recipient, quantity });
            }
        }
        Ok((
            Self {
                version,
                reversal_id,
                epoch,
                reason_code,
                corrected_distribution,
                corrected_settlement_contributions,
                settlement_authority: String::new(),
                evidence_digest: [0u8; 32],
            },
            input,
        ))
    }

    pub fn looks_like(bytes: &[u8]) -> bool {
        let mut input = bytes;
        decode_string(&mut input).ok().is_some_and(|tag| {
            tag == CIVIC_SETTLEMENT_REVERSAL_TAG || tag == CIVIC_SETTLEMENT_REVERSAL_TAG_V2
        })
    }

    fn encode_tag_and_version(&self) -> (&'static str, u32) {
        if self.is_v2() {
            (CIVIC_SETTLEMENT_REVERSAL_TAG_V2, CIVIC_SETTLEMENT_REVERSAL_TX_VERSION_V2)
        } else {
            (CIVIC_SETTLEMENT_REVERSAL_TAG, CIVIC_SETTLEMENT_REVERSAL_TX_VERSION)
        }
    }
}

pub struct CivicSettlementApplyContext<'a> {
    pub height: u64,
    pub network_id: &'a str,
    pub chain_id: &'a str,
    pub production_network_enabled: bool,
    pub crypto: &'a dyn crate::crypto_policy::AssetCrypto,
    pub crypto_policy: &'a crate::crypto_policy::CryptoPolicy,
}

pub fn verify_civic_settlement_reversal_authorization(
    ledger: &NativeAssetLedger,
    authorization: &IssuanceAuthorization,
    payload: &CivicSettlementReversalPayload,
    ctx: &IssuanceVerifyCtx<'_>,
) -> Result<(), AssetError> {
    if !payload.is_v2() {
        return Err(AssetError::UnauthorizedCivicSettlement);
    }
    if authorization.issuer != SKYREY_CIVIC_SETTLEMENT_ISSUER_TESTNET {
        return Err(AssetError::UnauthorizedCivicSettlement);
    }
    ledger
        .require_skyrey_settlement_authority(&authorization.issuer, &authorization.public_key)
        .map_err(|_| AssetError::UnauthorizedCivicSettlement)?;
    verify_common(authorization, ctx)?;
    if authorization.asset_id != NativeAssetId::SkyReyCoin {
        return Err(AssetError::UnauthorizedCivicSettlement);
    }
    if authorization.issuance_policy != SKYREY_CIVIC_SETTLEMENT_REVERSAL_POLICY {
        return Err(AssetError::UnauthorizedCivicSettlement);
    }
    if authorization.authorization_id != payload.reversal_id {
        return Err(AssetError::UnauthorizedCivicSettlement);
    }
    if authorization.issuer != SKYREY_CIVIC_SETTLEMENT_ISSUER_TESTNET {
        return Err(AssetError::UnauthorizedCivicSettlement);
    }
    let expected_proof = format!("civic.reversal.epoch:{}", payload.epoch);
    if authorization.proof_reference != expected_proof {
        return Err(AssetError::UnauthorizedCivicSettlement);
    }
    Ok(())
}

pub fn apply_civic_settlement_reversal(
    ledger: &mut NativeAssetLedger,
    payload: &CivicSettlementReversalPayload,
    authorization: Option<&IssuanceAuthorization>,
    ctx: &CivicSettlementApplyContext<'_>,
) -> Result<(), AssetError> {
    use crate::emit_epoch::skyrey_network_allows_emission;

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
    let params =
        crate::emit_epoch::wise_parameter_set(&issuance.parameter_set_version, issuance.epoch)?;
    if issuance.parameter_set_version
        != crate::emit_epoch::SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION_V2
        && !crate::emit_epoch::is_testnet_wise_parameter_set(&issuance.parameter_set_version)
    {
        return Err(AssetError::StatefulInvalid);
    }
    let release_height =
        issuance.height.checked_add(params.challenge_window_blocks).ok_or(AssetError::Overflow)?;
    if ctx.height >= release_height {
        return Err(AssetError::ReversalWindowClosed);
    }
    ledger.release_mature_challenge_holds(ctx.height)?;

    let burns_total = if payload.is_v2() {
        verify_civic_settlement_reversal_v2(ledger, payload, authorization, ctx, &issuance)?
    } else {
        apply_development_v2_reversal(ledger, payload, ctx, &issuance)?
    };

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
    if let Some(auth) = authorization {
        ledger
            .used_authorizations
            .insert(auth.authorization_id.clone(), payload.reversal_id.clone());
    }
    ledger.reconcile_all()?;
    Ok(())
}

fn apply_development_v2_reversal(
    ledger: &mut NativeAssetLedger,
    payload: &CivicSettlementReversalPayload,
    ctx: &CivicSettlementApplyContext<'_>,
    issuance: &crate::state::SkyReyEpochIssuanceRecord,
) -> Result<u128, AssetError> {
    if issuance.parameter_set_version != SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION_V2 {
        return Err(AssetError::StatefulInvalid);
    }
    if !skyrey_network_allows_v1_arbitrary_emit(ctx.network_id) {
        return Err(AssetError::PolicyDenied);
    }
    if payload.settlement_authority != SKYREY_CIVIC_SETTLEMENT_ISSUER {
        return Err(AssetError::UnauthorizedCivicSettlement);
    }
    let mut seen = std::collections::BTreeSet::new();
    let mut burns_total = 0u128;
    for entry in &payload.corrected_distribution {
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
            &payload.reversal_id,
        )?;
        burns_total = burns_total.checked_add(burn_amount).ok_or(AssetError::Overflow)?;
    }
    Ok(burns_total)
}

fn verify_civic_settlement_reversal_v2(
    ledger: &mut NativeAssetLedger,
    payload: &CivicSettlementReversalPayload,
    authorization: Option<&IssuanceAuthorization>,
    ctx: &CivicSettlementApplyContext<'_>,
    issuance: &crate::state::SkyReyEpochIssuanceRecord,
) -> Result<u128, AssetError> {
    if issuance.parameter_set_version != SKYREY_TESTNET_PARAMETER_SET_VERSION_V3 {
        return Err(AssetError::StatefulInvalid);
    }
    let auth = authorization.ok_or(AssetError::UnauthorizedCivicSettlement)?;
    if ledger.used_authorizations.contains_key(&auth.authorization_id) {
        return Err(AssetError::IssuanceReplay);
    }
    let verify_ctx = IssuanceVerifyCtx {
        crypto: ctx.crypto,
        policy: ctx.crypto_policy,
        height: ctx.height,
        network_id: ctx.network_id,
        chain_id: ctx.chain_id,
    };
    verify_civic_settlement_reversal_authorization(ledger, auth, payload, &verify_ctx)?;

    let anchored =
        ledger.skyrey_settlements.get(&payload.epoch).ok_or(AssetError::StatefulInvalid)?;
    let params = wise_parameter_set(&issuance.parameter_set_version, payload.epoch)?;
    let mut sorted = payload.corrected_settlement_contributions.clone();
    sorted.sort_by(|a, b| a.epoch_pseudonym.cmp(&b.epoch_pseudonym));
    let mut seen = std::collections::BTreeSet::new();
    for entry in &sorted {
        if entry.epoch_pseudonym.is_empty() || entry.delta_r_minor == 0 {
            return Err(AssetError::StatelessInvalid);
        }
        if !seen.insert(entry.epoch_pseudonym.clone()) {
            return Err(AssetError::StatelessInvalid);
        }
    }
    let pairs: Vec<(String, u128)> =
        sorted.iter().map(|c| (c.epoch_pseudonym.clone(), c.delta_r_minor)).collect();
    let w_q32 = aggregate_w_q32(&sorted)?;
    let emission_total = wise_emission_total(w_q32, &params)?;
    if emission_total > issuance.total_quantity {
        return Err(AssetError::StatelessInvalid);
    }
    let shares =
        wise_split_for_parameter_set(&issuance.parameter_set_version, &pairs, emission_total)?;
    let mut corrected_by_address: std::collections::BTreeMap<String, u128> =
        std::collections::BTreeMap::new();
    for share in shares {
        let mapped = anchored
            .mappings
            .iter()
            .find(|m| m.epoch_pseudonym == share.epoch_pseudonym)
            .ok_or(AssetError::StatelessInvalid)?;
        let entry = corrected_by_address.entry(mapped.testnet_address.clone()).or_insert(0);
        *entry = entry.checked_add(share.quantity).ok_or(AssetError::Overflow)?;
    }
    let mut recipients: Vec<String> = ledger
        .skyrey_challenge_lock_index
        .keys()
        .filter(|(epoch, _)| *epoch == payload.epoch)
        .map(|(_, recipient)| recipient.clone())
        .collect();
    recipients.sort();
    recipients.dedup();
    let mut burns_total = 0u128;
    for recipient in recipients {
        let corrected = corrected_by_address.get(&recipient).copied().unwrap_or(0);
        let burn_amount = ledger.burn_challenge_hold_remainder(
            payload.epoch,
            &recipient,
            corrected,
            ctx.height,
            &payload.reversal_id,
        )?;
        burns_total = burns_total.checked_add(burn_amount).ok_or(AssetError::Overflow)?;
    }
    Ok(burns_total)
}
