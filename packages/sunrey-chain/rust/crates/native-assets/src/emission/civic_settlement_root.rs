//! Civic settlement root payload bound to EMIT_EPOCH v2 (hashes only).

use sunrey_protocol::{domain_payload, encode_string};

/// # I1 compile-time guard
///
/// ```compile_fail
/// use sunrey_native_assets::emission::CivicSettlementRootPayload;
/// let _ = CivicSettlementRootPayload {
///     tag: sunrey_native_assets::emission::CIVIC_SETTLEMENT_ROOT_PAYLOAD_TAG.to_string(),
///     settlement_id: String::new(),
///     epoch_id: String::new(),
///     emission_root_digest: [0u8; 32],
///     distribution_root_digest: [0u8; 32],
///     work_units_minor: 0,
///     recorded_at_utc: String::new(),
///     lens_output: String::new(),
/// };
/// ```
pub const CIVIC_SETTLEMENT_ROOT_PAYLOAD_TAG: &str = "CivicSettlementRootV1";
pub const CIVIC_SETTLEMENT_ROOT_DOMAIN: &str = "sunrey/civic/settlement_root/v1";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CivicSettlementRootPayload {
    pub tag: String,
    pub settlement_id: String,
    pub epoch_id: String,
    pub emission_root_digest: [u8; 32],
    pub distribution_root_digest: [u8; 32],
    pub work_units_minor: u128,
    pub recorded_at_utc: String,
}

#[allow(dead_code)] // public I1 settlement-root digest helper (EMIT_EPOCH v2 path)
pub fn civic_settlement_root_digest(payload: &CivicSettlementRootPayload) -> [u8; 32] {
    use sha2::{Digest, Sha256};
    let mut body = Vec::new();
    encode_string(&mut body, &payload.settlement_id);
    encode_string(&mut body, &payload.epoch_id);
    sunrey_protocol::encode_bytes(&mut body, &payload.emission_root_digest);
    sunrey_protocol::encode_bytes(&mut body, &payload.distribution_root_digest);
    encode_string(&mut body, &payload.work_units_minor.to_string());
    encode_string(&mut body, &payload.recorded_at_utc);
    let framed = domain_payload(CIVIC_SETTLEMENT_ROOT_DOMAIN, &body);
    let hash = Sha256::digest(&framed);
    let mut out = [0u8; 32];
    out.copy_from_slice(&hash);
    out
}
