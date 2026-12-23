//! SkyRey blind reward voucher verification (RFC 9474 RSABSSA-SHA384-PSS-Randomized, ADR-0055).
//!
//! A voucher is `(prepared, signature)` where `prepared = r32 ‖ enc(schema) ‖ enc(epochId) ‖ u64(denomination) ‖ serial32`
//! (the same bytes `packages/civic-integrity/src/privacy/vouchers.ts` builds) and `signature` is a standard
//! RSASSA-PSS (SHA-384) signature over `prepared` under the epoch's voucher key for that denomination. A blind
//! signature finalizes to exactly such a signature, so verification is plain PSS verification.
//!
//! The voucher key itself is certified by the registered SkyRey settlement authority (F1): the authority signs
//! `H(domain ‖ u64 epoch ‖ u128 denomination ‖ bytes spki)`, and the redemption carries the key and that
//! certificate. Nothing here is a fixture secret; a voucher can only be minted by whoever holds the voucher key
//! the authority certified.

use rsa::pkcs8::DecodePublicKey;
use rsa::signature::Verifier;
use rsa::traits::PublicKeyParts;
use sha2::{Digest, Sha256, Sha384};
use sunrey_protocol::domain_payload;

use crate::crypto_policy::AssetCrypto;
use crate::error::AssetError;
use crate::skyrey_authorities::SKYREY_SETTLEMENT_AUTHORITY_ISSUER;
use crate::state::NativeAssetLedger;

pub const SKYREY_VOUCHER_SCHEMA: &str = "cip.skyrey_blind_voucher.v1";
pub const VOUCHER_SERIAL_DOMAIN: &str = "sunrey/civic/voucher_serial/v1";
pub const VOUCHER_KEY_CERTIFICATE_DOMAIN: &str = "sunrey/skyrey/voucher_key_certificate/v1";
pub const BLIND_RSA_PREPARE_PREFIX_BYTES: usize = 32;
pub const VOUCHER_SERIAL_BYTES: usize = 32;
pub const MIN_VOUCHER_KEY_BITS: usize = 2048;

/// Message the settlement authority signs to certify a voucher key.
pub fn voucher_key_certificate_message(
    epoch: u64,
    denomination_minor: u128,
    spki_der: &[u8],
) -> [u8; 32] {
    let mut payload = Vec::new();
    sunrey_protocol::encode_u64(&mut payload, epoch);
    sunrey_protocol::encode_u128(&mut payload, denomination_minor);
    sunrey_protocol::encode_bytes(&mut payload, spki_der);
    Sha256::digest(domain_payload(VOUCHER_KEY_CERTIFICATE_DOMAIN, &payload)).into()
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedVoucherMessage {
    pub epoch_id: String,
    pub denomination_minor: u64,
    pub serial: [u8; VOUCHER_SERIAL_BYTES],
}

/// Parse the prepared voucher bytes (after the 32-byte RFC 9474 randomizer).
pub fn parse_prepared_voucher(prepared: &[u8]) -> Result<ParsedVoucherMessage, AssetError> {
    if prepared.len() <= BLIND_RSA_PREPARE_PREFIX_BYTES {
        return Err(AssetError::StatelessInvalid);
    }
    let mut input = &prepared[BLIND_RSA_PREPARE_PREFIX_BYTES..];
    let schema =
        sunrey_protocol::decode_string(&mut input).map_err(|_| AssetError::StatelessInvalid)?;
    if schema != SKYREY_VOUCHER_SCHEMA {
        return Err(AssetError::StatelessInvalid);
    }
    let epoch_id =
        sunrey_protocol::decode_string(&mut input).map_err(|_| AssetError::StatelessInvalid)?;
    let denomination_minor =
        sunrey_protocol::decode_u64(&mut input).map_err(|_| AssetError::StatelessInvalid)?;
    if input.len() != VOUCHER_SERIAL_BYTES {
        return Err(AssetError::StatelessInvalid);
    }
    let mut serial = [0u8; VOUCHER_SERIAL_BYTES];
    serial.copy_from_slice(input);
    Ok(ParsedVoucherMessage { epoch_id, denomination_minor, serial })
}

/// `civicDomainDigest('sunrey/civic/voucher_serial/v1', enc(epochId) ‖ u64(denomination) ‖ serial)`.
pub fn voucher_serial_digest(parsed: &ParsedVoucherMessage) -> [u8; 32] {
    let mut payload = Vec::new();
    sunrey_protocol::encode_string(&mut payload, &parsed.epoch_id);
    sunrey_protocol::encode_u64(&mut payload, parsed.denomination_minor);
    payload.extend_from_slice(&parsed.serial);
    Sha256::digest(domain_payload(VOUCHER_SERIAL_DOMAIN, &payload)).into()
}

/// RSASSA-PSS (SHA-384) verification of a finalized RFC 9474 signature.
pub fn verify_rfc9474_signature(
    spki_der: &[u8],
    prepared: &[u8],
    signature: &[u8],
) -> Result<(), AssetError> {
    let key = rsa::RsaPublicKey::from_public_key_der(spki_der)
        .map_err(|_| AssetError::StatelessInvalid)?;
    if key.size() * 8 < MIN_VOUCHER_KEY_BITS {
        return Err(AssetError::StatelessInvalid);
    }
    let verifier = rsa::pss::VerifyingKey::<Sha384>::new(key);
    let signature =
        rsa::pss::Signature::try_from(signature).map_err(|_| AssetError::InvalidSignature)?;
    verifier.verify(prepared, &signature).map_err(|_| AssetError::InvalidSignature)
}

pub struct VoucherRedemptionProof<'a> {
    pub epoch: u64,
    pub denomination_minor: u128,
    pub prepared: &'a [u8],
    pub signature: &'a [u8],
    pub voucher_key_spki_der: &'a [u8],
    pub key_certificate_signature: &'a [u8],
}

/// Verify a redemption end to end and return the serial digest to spend.
pub fn verify_voucher_redemption(
    ledger: &NativeAssetLedger,
    crypto: &dyn AssetCrypto,
    proof: &VoucherRedemptionProof<'_>,
) -> Result<[u8; 32], AssetError> {
    if proof.denomination_minor == 0 || !proof.denomination_minor.is_power_of_two() {
        return Err(AssetError::StatelessInvalid);
    }
    let authority = ledger
        .skyrey_settlement_authorities
        .get(SKYREY_SETTLEMENT_AUTHORITY_ISSUER)
        .ok_or(AssetError::WrongAuthority)?;
    let certificate = voucher_key_certificate_message(
        proof.epoch,
        proof.denomination_minor,
        proof.voucher_key_spki_der,
    );
    crypto
        .verify(authority, &certificate, proof.key_certificate_signature)
        .map_err(|_| AssetError::WrongAuthority)?;
    let parsed = parse_prepared_voucher(proof.prepared)?;
    if parsed.epoch_id != proof.epoch.to_string()
        || u128::from(parsed.denomination_minor) != proof.denomination_minor
    {
        return Err(AssetError::StatelessInvalid);
    }
    verify_rfc9474_signature(proof.voucher_key_spki_der, proof.prepared, proof.signature)?;
    Ok(voucher_serial_digest(&parsed))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn vectors() -> serde_json::Value {
        serde_json::from_str(include_str!("fixtures/rfc9474_voucher_vectors.json")).unwrap()
    }

    fn hex_field(v: &serde_json::Value, name: &str) -> Vec<u8> {
        hex::decode(v[name].as_str().unwrap()).unwrap()
    }

    #[test]
    fn typescript_vectors_verify_and_parse() {
        let v = vectors();
        let spki = hex_field(&v, "spki");
        for name in ["a", "b"] {
            let prepared = hex_field(&v, &format!("{name}_prepared"));
            let sig = hex_field(&v, &format!("{name}_sig"));
            verify_rfc9474_signature(&spki, &prepared, &sig).unwrap();
            let parsed = parse_prepared_voucher(&prepared).unwrap();
            assert_eq!(parsed.epoch_id, "1");
            assert_eq!(parsed.denomination_minor, 1 << 20);
        }
    }

    #[test]
    fn tampered_message_and_swapped_signature_fail() {
        let v = vectors();
        let spki = hex_field(&v, "spki");
        let mut prepared = hex_field(&v, "a_prepared");
        let sig_a = hex_field(&v, "a_sig");
        let sig_b = hex_field(&v, "b_sig");
        assert!(verify_rfc9474_signature(&spki, &prepared, &sig_b).is_err());
        let last = prepared.len() - 1;
        prepared[last] ^= 1;
        assert!(verify_rfc9474_signature(&spki, &prepared, &sig_a).is_err());
    }

    #[test]
    fn serial_digests_differ_per_voucher() {
        let v = vectors();
        let a =
            voucher_serial_digest(&parse_prepared_voucher(&hex_field(&v, "a_prepared")).unwrap());
        let b =
            voucher_serial_digest(&parse_prepared_voucher(&hex_field(&v, "b_prepared")).unwrap());
        assert_ne!(a, b);
    }
}

#[cfg(test)]
mod cross_language {
    use super::*;

    /// Same value as `voucherKeyCertificateMessage(1n, 1n << 20n, 0xabcd)` in packages/sunrey-chain/src/native-assets/redeem-voucher.ts.
    #[test]
    fn certificate_message_matches_typescript() {
        let digest = voucher_key_certificate_message(1, 1 << 20, &[0xab, 0xcd]);
        assert_eq!(hex::encode(digest), CERT_VECTOR);
    }

    const CERT_VECTOR: &str = "5ef3faf000b5e284ce647bba49f2e93c6f35a1c76d912a23a304bee8f8c3ca26";
}
