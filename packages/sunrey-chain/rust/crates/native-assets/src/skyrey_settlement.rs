//! Anchored SkyRey civic settlement roots (Wave 2 — development settlement authority).

use sha2::{Digest, Sha256};
use sunrey_protocol::{domain_payload, encode_string, encode_u128, encode_u64};

use crate::error::AssetError;
use crate::wise::{
    validate_ascii_epoch_label, wise_split_for_parameter_set, work_minor_to_w_q32, WiseParameterSet,
};

pub const SETTLEMENT_CONTRIBUTION_LEAF_DOMAIN: &str =
    "sunrey/civic/settlement_contribution_leaf/v1";
pub const SETTLEMENT_MERKLE_DOMAIN: &str = "sunrey.merkle.v1";
pub const SETTLEMENT_ANCHOR_TAG: &str = "SkyReySettlementAnchorV1";

/// # I1 compile-time guard (`SkyReySettlementAnchorV1` wire body)
///
/// ```compile_fail
/// use sunrey_native_assets::skyrey_settlement::SkyReySettlementAnchorPayload;
/// let _ = SkyReySettlementAnchorPayload {
///     settlement_epoch: 1,
///     settlement_id: String::new(),
///     recorded_at_utc: String::new(),
///     emission_record_digest: [0u8; 32],
///     parameter_set_version: String::new(),
///     contributions: vec![],
///     mappings: vec![],
///     lens_output: String::new(),
/// };
/// ```
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SettlementContribution {
    pub epoch_pseudonym: String,
    pub delta_r_minor: u128,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PseudonymAddressMapping {
    pub epoch_pseudonym: String,
    pub testnet_address: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SkyReySettlementAnchorPayload {
    pub settlement_epoch: u64,
    pub settlement_id: String,
    pub recorded_at_utc: String,
    pub emission_record_digest: [u8; 32],
    pub parameter_set_version: String,
    pub contributions: Vec<SettlementContribution>,
    pub mappings: Vec<PseudonymAddressMapping>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SkyReyAnchoredSettlement {
    pub settlement_epoch: u64,
    pub settlement_root_digest: [u8; 32],
    pub contributions_merkle_root: [u8; 32],
    pub w_q32: i128,
    pub contributions: Vec<SettlementContribution>,
    pub mappings: Vec<PseudonymAddressMapping>,
    pub parameter_set_version: String,
    pub anchor_height: u64,
}

fn domain_hash(domain: &str, payload: &[u8]) -> [u8; 32] {
    let framed = domain_payload(domain, payload);
    Sha256::digest(&framed).into()
}

pub fn contribution_leaf_hash(epoch_pseudonym: &str, delta_r_minor: u128) -> [u8; 32] {
    let mut payload = Vec::new();
    encode_string(&mut payload, epoch_pseudonym);
    encode_u128(&mut payload, delta_r_minor);
    domain_hash(SETTLEMENT_CONTRIBUTION_LEAF_DOMAIN, &payload)
}

pub fn contributions_merkle_root(
    contributions: &[SettlementContribution],
) -> Result<[u8; 32], AssetError> {
    if contributions.is_empty() {
        return Err(AssetError::StatelessInvalid);
    }
    let mut sorted: Vec<&SettlementContribution> = contributions.iter().collect();
    sorted.sort_by(|a, b| a.epoch_pseudonym.cmp(&b.epoch_pseudonym));
    let mut seen = std::collections::BTreeSet::new();
    let mut level: Vec<[u8; 32]> = Vec::with_capacity(sorted.len());
    for entry in sorted {
        if !seen.insert(entry.epoch_pseudonym.clone()) {
            return Err(AssetError::StatelessInvalid);
        }
        validate_ascii_epoch_label(&entry.epoch_pseudonym)?;
        if entry.delta_r_minor == 0 {
            return Err(AssetError::StatelessInvalid);
        }
        level.push(contribution_leaf_hash(&entry.epoch_pseudonym, entry.delta_r_minor));
    }
    while level.len() > 1 {
        let mut next = Vec::with_capacity(level.len().div_ceil(2));
        for pair in level.chunks(2) {
            if pair.len() == 1 {
                next.push(pair[0]);
            } else {
                let mut payload = Vec::with_capacity(64);
                payload.extend_from_slice(&pair[0]);
                payload.extend_from_slice(&pair[1]);
                next.push(domain_hash(SETTLEMENT_MERKLE_DOMAIN, &payload));
            }
        }
        level = next;
    }
    Ok(level[0])
}

pub fn aggregate_w_q32(contributions: &[SettlementContribution]) -> Result<i128, AssetError> {
    let sum = contributions
        .iter()
        .try_fold(0u128, |acc, c| acc.checked_add(c.delta_r_minor))
        .ok_or(AssetError::Overflow)?;
    work_minor_to_w_q32(sum)
}

pub fn settlement_distribution_root_digest(
    mappings: &[PseudonymAddressMapping],
    wise_shares: &[(String, u128)],
) -> Result<[u8; 32], AssetError> {
    let mut map: std::collections::BTreeMap<&str, &str> = std::collections::BTreeMap::new();
    for m in mappings {
        validate_ascii_epoch_label(&m.epoch_pseudonym)?;
        validate_ascii_epoch_label(&m.testnet_address)?;
        if m.epoch_pseudonym.is_empty()
            || m.testnet_address.is_empty()
            || map.insert(&m.epoch_pseudonym, &m.testnet_address).is_some()
        {
            return Err(AssetError::StatelessInvalid);
        }
        if m.testnet_address.starts_with("sunrey:") || m.testnet_address.starts_with("subj_") {
            return Err(AssetError::StatelessInvalid);
        }
    }
    let mut merged: std::collections::BTreeMap<String, u128> = std::collections::BTreeMap::new();
    for (pseudonym, qty) in wise_shares {
        let addr = map.get(pseudonym.as_str()).ok_or(AssetError::StatelessInvalid)?;
        let entry = merged.entry((*addr).to_string()).or_insert(0);
        *entry = entry.checked_add(*qty).ok_or(AssetError::Overflow)?;
    }
    crate::distribution::distribution_merkle_root(
        &merged
            .into_iter()
            .map(|(recipient, quantity)| crate::distribution::DistributionEntry {
                recipient,
                quantity,
            })
            .collect::<Vec<_>>(),
    )
}

pub fn settlement_root_header_digest(
    settlement_id: &str,
    epoch_id: &str,
    emission_root_digest: &[u8; 32],
    distribution_root_digest: &[u8; 32],
    recorded_at_utc: &str,
) -> [u8; 32] {
    let mut payload = Vec::new();
    encode_string(&mut payload, settlement_id);
    encode_string(&mut payload, epoch_id);
    let er = hex::encode(emission_root_digest);
    let dr = hex::encode(distribution_root_digest);
    encode_string(&mut payload, &er);
    encode_string(&mut payload, &dr);
    encode_string(&mut payload, recorded_at_utc);
    domain_hash("sunrey/civic/settlement_root/v1", &payload)
}

impl SkyReySettlementAnchorPayload {
    pub fn encode(&self) -> Vec<u8> {
        let mut out = Vec::new();
        encode_string(&mut out, SETTLEMENT_ANCHOR_TAG);
        encode_u64(&mut out, self.settlement_epoch);
        encode_string(&mut out, &self.settlement_id);
        encode_string(&mut out, &self.recorded_at_utc);
        sunrey_protocol::encode_bytes(&mut out, &self.emission_record_digest);
        encode_string(&mut out, &self.parameter_set_version);
        encode_u32_len(&mut out, self.contributions.len());
        for c in &self.contributions {
            encode_string(&mut out, &c.epoch_pseudonym);
            encode_u128(&mut out, c.delta_r_minor);
        }
        encode_u32_len(&mut out, self.mappings.len());
        for m in &self.mappings {
            encode_string(&mut out, &m.epoch_pseudonym);
            encode_string(&mut out, &m.testnet_address);
        }
        out
    }

    pub fn looks_like(bytes: &[u8]) -> bool {
        let mut input = bytes;
        sunrey_protocol::decode_string(&mut input)
            .ok()
            .is_some_and(|tag| tag == SETTLEMENT_ANCHOR_TAG)
    }

    pub fn decode(bytes: &[u8]) -> Result<Self, AssetError> {
        let mut input = bytes;
        let tag =
            sunrey_protocol::decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if tag != SETTLEMENT_ANCHOR_TAG {
            return Err(AssetError::SchemaInvalid);
        }
        let settlement_epoch =
            sunrey_protocol::decode_u64(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let settlement_id =
            sunrey_protocol::decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let recorded_at_utc =
            sunrey_protocol::decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let emission_bytes =
            sunrey_protocol::decode_bytes(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        if emission_bytes.len() != 32 {
            return Err(AssetError::SchemaInvalid);
        }
        let mut emission_record_digest = [0u8; 32];
        emission_record_digest.copy_from_slice(&emission_bytes);
        let parameter_set_version =
            sunrey_protocol::decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let ccount = decode_u32_len(&mut input)? as usize;
        let mut contributions = Vec::with_capacity(ccount);
        for _ in 0..ccount {
            let epoch_pseudonym =
                sunrey_protocol::decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            let delta_r_minor =
                sunrey_protocol::decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            contributions.push(SettlementContribution { epoch_pseudonym, delta_r_minor });
        }
        let mcount = decode_u32_len(&mut input)? as usize;
        let mut mappings = Vec::with_capacity(mcount);
        for _ in 0..mcount {
            let epoch_pseudonym =
                sunrey_protocol::decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            let testnet_address =
                sunrey_protocol::decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            mappings.push(PseudonymAddressMapping { epoch_pseudonym, testnet_address });
        }
        if !input.is_empty() {
            return Err(AssetError::SchemaInvalid);
        }
        Ok(Self {
            settlement_epoch,
            settlement_id,
            recorded_at_utc,
            emission_record_digest,
            parameter_set_version,
            contributions,
            mappings,
        })
    }

    pub fn verify_body(
        &self,
        params: &WiseParameterSet,
    ) -> Result<SkyReyAnchoredSettlement, AssetError> {
        let contributions_merkle_root = contributions_merkle_root(&self.contributions)?;
        let w_q32 = aggregate_w_q32(&self.contributions)?;
        let emission_total = crate::wise::wise_emission_total(w_q32, params)?;
        let contrib_pairs: Vec<(String, u128)> = self
            .contributions
            .iter()
            .map(|c| (c.epoch_pseudonym.clone(), c.delta_r_minor))
            .collect();
        let shares = wise_split_for_parameter_set(
            &self.parameter_set_version,
            &contrib_pairs,
            emission_total,
        )?;
        let share_pairs: Vec<(String, u128)> =
            shares.iter().map(|s| (s.epoch_pseudonym.clone(), s.quantity)).collect();
        let distribution_root = if self.mappings.is_empty()
            && self.parameter_set_version
                == crate::emit_epoch::SKYREY_TESTNET_PARAMETER_SET_VERSION_V3
        {
            crate::voucher_pool::blind_voucher_distribution_root_sentinel()
        } else {
            settlement_distribution_root_digest(&self.mappings, &share_pairs)?
        };
        let settlement_root_digest = settlement_root_header_digest(
            &self.settlement_id,
            &self.settlement_epoch.to_string(),
            &self.emission_record_digest,
            &distribution_root,
            &self.recorded_at_utc,
        );
        Ok(SkyReyAnchoredSettlement {
            settlement_epoch: self.settlement_epoch,
            settlement_root_digest,
            contributions_merkle_root,
            w_q32,
            contributions: self.contributions.clone(),
            mappings: self.mappings.clone(),
            parameter_set_version: self.parameter_set_version.clone(),
            anchor_height: 0,
        })
    }
}

fn encode_u32_len(out: &mut Vec<u8>, len: usize) {
    sunrey_protocol::encode_u32(out, len as u32);
}

fn decode_u32_len(input: &mut &[u8]) -> Result<u32, AssetError> {
    sunrey_protocol::decode_u32(input).map_err(|_| AssetError::DecodeFailed)
}
