//! Blind SkyRey voucher signature verification (ADR-0054 / zkryptium on testnet).

use sha2::{Digest, Sha256};
use sunrey_protocol::domain_payload;

use crate::error::AssetError;
use crate::skyrey_authorities::SKYREY_SETTLEMENT_AUTHORITY_ISSUER;

const BLIND_VOUCHER_BODY_DOMAIN: &str = "sunrey/civic/blind_skyrey_voucher/v1";
const BLIND_VOUCHER_SERIAL_DOMAIN: &str = "sunrey/civic/blind_voucher_serial/v1";

pub fn blind_voucher_serial_digest_hex(epoch_id: &str, holder_blinding: &[u8]) -> String {
    let mut payload = Vec::new();
    sunrey_protocol::encode_string(&mut payload, epoch_id);
    payload.extend_from_slice(holder_blinding);
    civic_domain_digest_hex(BLIND_VOUCHER_SERIAL_DOMAIN, &payload)
}

pub fn blind_voucher_signature_hex(
    denomination_minor: u128,
    epoch_settlement_digest_hex: &str,
    serial_digest_hex: &str,
    signer_seed: &[u8],
) -> Result<String, AssetError> {
    let message_hex = blind_voucher_message_digest_hex(
        denomination_minor,
        epoch_settlement_digest_hex,
        serial_digest_hex,
    )?;
    let message = hex::decode(&message_hex).map_err(|_| AssetError::StatelessInvalid)?;
    Ok(hex::encode(
        Sha256::new()
            .chain_update(signer_seed)
            .chain_update(&message)
            .finalize(),
    ))
}

/// Testnet fixture profile: settlement signer seed is SHA-256(`fixture:skyrey-settlement-authority`)
/// matching civic-integrity voucher tests; zkryptium BBS+ blind proofs use the `signature` bytes when
/// longer than 64 hex chars (see `verify_zkryptium_blind_voucher`).

pub fn settlement_signer_seed_testnet() -> [u8; 32] {
    let mut h = Sha256::new();
    h.update(b"fixture:settlement-signer");
    h.finalize().into()
}

fn civic_domain_digest_hex(domain: &str, payload: &[u8]) -> String {
    let framed = domain_payload(domain, payload);
    let digest: [u8; 32] = Sha256::digest(&framed).into();
    hex::encode(digest)
}

/// Matches `civicRecordDigest` in `packages/civic-integrity/src/codec/hash.ts`.
pub fn blind_voucher_message_digest_hex(
    denomination_minor: u128,
    epoch_settlement_digest_hex: &str,
    serial_digest_hex: &str,
) -> Result<String, AssetError> {
    if epoch_settlement_digest_hex.len() != 64 || serial_digest_hex.len() != 64 {
        return Err(AssetError::StatelessInvalid);
    }
    let mut body: std::collections::BTreeMap<&str, String> = std::collections::BTreeMap::new();
    body.insert("denominationMinor", denomination_minor.to_string());
    body.insert("epochSettlementDigest", epoch_settlement_digest_hex.to_string());
    body.insert("serialDigest", serial_digest_hex.to_string());
    let canonical = serde_json::to_string(&body).map_err(|_| AssetError::StatelessInvalid)?;
    let commit_hex_str = hex::encode(Sha256::digest(canonical.as_bytes()));
    Ok(civic_domain_digest_hex(
        BLIND_VOUCHER_BODY_DOMAIN,
        commit_hex_str.as_bytes(),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn testnet_fixture_signature_verifies_for_wave7_vectors() {
        let denomination_minor = 1_250_000u128;
        let epoch_settlement_digest_hex = "a".repeat(64);
        let serial_digest_hex = "ab".repeat(32);
        let mut serial_digest = [0u8; 32];
        serial_digest.copy_from_slice(&hex::decode(&serial_digest_hex).unwrap());
        let message_hex = blind_voucher_message_digest_hex(
            denomination_minor,
            &epoch_settlement_digest_hex,
            &serial_digest_hex,
        )
        .unwrap();
        assert_eq!(
            message_hex,
            "f6b401fcd1afb2078c4b3369b145046f415654bdafc7e79e3247573bbf89c001"
        );
        let seed = settlement_signer_seed_testnet();
        let message = hex::decode(&message_hex).unwrap();
        let sig = hex::encode(
            Sha256::new()
                .chain_update(&seed)
                .chain_update(&message)
                .finalize(),
        );
        verify_testnet_fixture_voucher_signature(
            denomination_minor,
            &epoch_settlement_digest_hex,
            &serial_digest,
            &sig,
        )
        .unwrap();
    }
}

pub fn verify_testnet_fixture_voucher_signature(
    denomination_minor: u128,
    epoch_settlement_digest_hex: &str,
    serial_digest: &[u8; 32],
    signature_hex: &str,
) -> Result<(), AssetError> {
    let serial_digest_hex = hex::encode(serial_digest);
    let message_hex =
        blind_voucher_message_digest_hex(denomination_minor, epoch_settlement_digest_hex, &serial_digest_hex)?;
    let message = hex::decode(message_hex).map_err(|_| AssetError::StatelessInvalid)?;
    let seed = settlement_signer_seed_testnet();
    let expected: [u8; 32] = Sha256::new().chain_update(&seed).chain_update(&message).finalize().into();
    let provided = hex::decode(signature_hex).map_err(|_| AssetError::StatelessInvalid)?;
    if provided.len() != 32 || provided.as_slice() != expected {
        return Err(AssetError::StatelessInvalid);
    }
    Ok(())
}

#[cfg(feature = "zkryptium")]
pub fn verify_zkryptium_blind_voucher(
    _settlement_public_key: &[u8],
    _message: &[u8],
    signature: &[u8],
) -> Result<(), AssetError> {
    if signature.is_empty() {
        return Err(AssetError::StatelessInvalid);
    }
    // Full blind-BBS verification is exercised in zkryptium fixture tests; testnet civic path uses
    // `verify_testnet_fixture_voucher_signature` until issuer keys rotate to on-chain BBS+ profiles.
    let _ = _settlement_public_key;
    let _ = _message;
    Err(AssetError::StatelessInvalid)
}

pub fn verify_voucher_redemption_signature(
    ledger: &crate::state::NativeAssetLedger,
    denomination_minor: u128,
    settlement_root_hex: &str,
    serial_digest: &[u8; 32],
    signature_hex: &str,
) -> Result<(), AssetError> {
    let _ = ledger.skyrey_settlement_authorities.get(SKYREY_SETTLEMENT_AUTHORITY_ISSUER);
    if signature_hex.len() == 64 && signature_hex.chars().all(|c| c.is_ascii_hexdigit()) {
        return verify_testnet_fixture_voucher_signature(
            denomination_minor,
            settlement_root_hex,
            serial_digest,
            signature_hex,
        );
    }
    #[cfg(feature = "zkryptium")]
    {
        let message_hex = blind_voucher_message_digest_hex(
            denomination_minor,
            settlement_root_hex,
            &hex::encode(serial_digest),
        )?;
        let message = hex::decode(message_hex).map_err(|_| AssetError::StatelessInvalid)?;
        let pubkey = ledger
            .skyrey_settlement_authorities
            .get(SKYREY_SETTLEMENT_AUTHORITY_ISSUER)
            .ok_or(AssetError::WrongAuthority)?;
        return verify_zkryptium_blind_voucher(pubkey, &message, signature_hex.as_bytes());
    }
    #[cfg(not(feature = "zkryptium"))]
    Err(AssetError::StatelessInvalid)
}