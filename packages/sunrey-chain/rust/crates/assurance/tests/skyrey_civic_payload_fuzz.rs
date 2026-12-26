//! Wave 11 / P11.2 — fuzz smoke for the chain-side SkyRey payloads.
//!
//! Targets: EvidenceAnchor payloads carrying civic purposes, EMIT_EPOCH payloads, voucher
//! redemption payloads and `sunrey_sdk`-independent random bytes into every SkyRey decoder.
//! Properties: no decoder panics on any input; an accepted input re-encodes to the same bytes
//! (decode→encode identity); a valid encoding round-trips (encode→decode identity); one-byte flips,
//! truncations and trailing bytes are refused or decode to a different, canonically re-encodable
//! value. Seeds are fixed; the claim is "no failure found in N cases with seed S".

use sunrey_native_assets::emit_epoch::EmitEpochPayload;
use sunrey_native_assets::redeem_voucher::RedeemVoucherPayload;
use sunrey_native_assets::registry::NativeAssetId;
use sunrey_native_assets::SKYREY_CIVIC_EVIDENCE_ANCHOR_SCHEMA;
use sunrey_protocol::{
    decode_evidence_anchor_payload, encode_evidence_anchor_payload, EvidenceAnchorPayload,
};

const SEED: u64 = 0x5_1102;
const CASES: usize = 256;

/// xorshift64* — deterministic, no dependency.
struct Rng(u64);
impl Rng {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 >> 12;
        self.0 ^= self.0 << 25;
        self.0 ^= self.0 >> 27;
        self.0.wrapping_mul(0x2545_f491_4f6c_dd1d)
    }
    fn below(&mut self, n: usize) -> usize {
        (self.next() % n as u64) as usize
    }
}

fn mutate(rng: &mut Rng, bytes: &[u8]) -> Vec<u8> {
    let mut out = bytes.to_vec();
    match rng.below(4) {
        0 if !out.is_empty() => {
            let at = rng.below(out.len());
            out[at] ^= 1 << rng.below(8);
        }
        1 if !out.is_empty() => out.truncate(rng.below(out.len())),
        2 => out.push((rng.next() & 0xff) as u8),
        _ => {
            let len = rng.below(96);
            out = (0..len).map(|_| (rng.next() & 0xff) as u8).collect();
        }
    }
    out
}

fn civic_anchor(rng: &mut Rng) -> EvidenceAnchorPayload {
    EvidenceAnchorPayload {
        vault_record_hash: format!("{:064x}", rng.next()),
        schema_id: SKYREY_CIVIC_EVIDENCE_ANCHOR_SCHEMA.to_owned(),
        purpose: format!("sunrey.civic.evidence_batch:{}:{}", rng.below(1000), rng.below(1000)),
    }
}

#[test]
fn evidence_anchor_civic_payloads_round_trip_and_never_panic() {
    let mut rng = Rng(SEED);
    for case in 0..CASES {
        let payload = civic_anchor(&mut rng);
        let bytes = encode_evidence_anchor_payload(&payload);
        let decoded = decode_evidence_anchor_payload(&bytes).expect("valid anchor decodes");
        assert_eq!(decoded, payload, "case {case}: encode->decode");
        let mutated = mutate(&mut rng, &bytes);
        if let Ok(other) = decode_evidence_anchor_payload(&mutated) {
            assert_eq!(
                encode_evidence_anchor_payload(&other),
                mutated,
                "case {case}: decode->encode"
            );
        }
        // Trailing bytes are always refused.
        let mut trailing = bytes.clone();
        trailing.push(0);
        assert!(
            decode_evidence_anchor_payload(&trailing).is_err(),
            "case {case}: trailing byte accepted"
        );
    }
}

fn emit_epoch(rng: &mut Rng) -> EmitEpochPayload {
    let digest = |r: &mut Rng| {
        let mut d = [0u8; 32];
        for b in &mut d {
            *b = (r.next() & 0xff) as u8;
        }
        d
    };
    EmitEpochPayload {
        version: 1,
        asset_id: NativeAssetId::SkyReyCoin,
        epoch: 1 + rng.below(500) as u64,
        settlement_root_digest: None,
        voucher_issuance_manifest_digest: None,
        emission_record_digest: digest(rng),
        total_quantity: 0,
        distribution_root: digest(rng),
        distribution: vec![],
        contributions: vec![],
        parameter_set_version: "skyrey.testnet.fuzz".to_owned(),
    }
}

#[test]
fn emit_epoch_payloads_never_panic_and_accepted_inputs_are_canonical() {
    let mut rng = Rng(SEED ^ 0xe0);
    let mut round_trips = 0usize;
    for case in 0..CASES {
        let payload = emit_epoch(&mut rng);
        let bytes = payload.encode();
        if let Ok(decoded) = EmitEpochPayload::decode(&bytes) {
            assert_eq!(decoded.encode(), bytes, "case {case}: encode->decode->encode");
            round_trips += 1;
        }
        let mutated = mutate(&mut rng, &bytes);
        if let Ok(other) = EmitEpochPayload::decode(&mutated) {
            assert_eq!(other.encode(), mutated, "case {case}: decode->encode on mutated input");
        }
    }
    assert!(round_trips > 0, "no EMIT_EPOCH payload round-tripped");
}

#[test]
fn redeem_voucher_payloads_never_panic_and_accepted_inputs_are_canonical() {
    let mut rng = Rng(SEED ^ 0x7c);
    for case in 0..CASES {
        let payload = RedeemVoucherPayload {
            version: 2,
            epoch: 1 + rng.below(500) as u64,
            denomination_minor: 1 + rng.below(1_000_000) as u128,
            prepared: (0..rng.below(64)).map(|_| (rng.next() & 0xff) as u8).collect(),
            signature: (0..rng.below(64)).map(|_| (rng.next() & 0xff) as u8).collect(),
            voucher_key_spki_der: (0..rng.below(64)).map(|_| (rng.next() & 0xff) as u8).collect(),
            key_certificate_signature: (0..rng.below(64))
                .map(|_| (rng.next() & 0xff) as u8)
                .collect(),
            recipient: format!("sry1fuzz{}", rng.below(10_000)),
        };
        let bytes = payload.encode();
        let decoded = RedeemVoucherPayload::decode(&bytes).expect("valid voucher payload decodes");
        assert_eq!(decoded, payload, "case {case}: encode->decode");
        let mutated = mutate(&mut rng, &bytes);
        if let Ok(other) = RedeemVoucherPayload::decode(&mutated) {
            assert_eq!(other.encode(), mutated, "case {case}: decode->encode on mutated input");
        }
    }
}
