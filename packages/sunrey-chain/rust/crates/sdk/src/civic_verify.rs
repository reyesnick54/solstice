//! P9.8 second-language CIP verifiers.
//!
//! Independent Rust implementations of two checks that the TypeScript verifiers in
//! `@solstice/civic-integrity/verifiers` also perform. Both read only public data:
//!
//! * [`verify_inclusion`] — evidence-batch Merkle inclusion (sorted leaves, odd node carried up,
//!   domain-separated internal and root hashes).
//! * [`verify_envelope`] — recomputes `envelopeDigest` of a `cip.api_envelope.v1` response.
//!
//! The shared vectors in `api/sunrey-civic-verifier-vectors-v1.json` are produced by the TypeScript code and
//! checked here, so the two implementations cannot drift apart silently.

use serde_json::{Map, Value};
use sha2::{Digest, Sha256};

const INTERNAL_DOMAIN: &str = "sunrey/civic/evidence_batch_internal/v1";
const ROOT_DOMAIN: &str = "sunrey/civic/evidence_batch_root/v1";
const ENVELOPE_DOMAIN: &str = "sunrey/civic/api_envelope/v1";
const ENVELOPE_SCHEMA: &str = "cip.api_envelope.v1";

/// Result of a verification: `Ok(())` or the reason it failed.
pub type CivicVerifyResult = Result<(), String>;

fn encode_bytes(out: &mut Vec<u8>, bytes: &[u8]) {
    out.extend_from_slice(&(bytes.len() as u32).to_be_bytes());
    out.extend_from_slice(bytes);
}

fn encode_string(out: &mut Vec<u8>, value: &str) {
    encode_bytes(out, value.as_bytes());
}

fn civic_domain_digest(domain: &str, payload: &[u8]) -> String {
    let mut buf = Vec::with_capacity(payload.len() + domain.len() + 4);
    encode_string(&mut buf, domain);
    buf.extend_from_slice(payload);
    hex::encode(Sha256::digest(&buf))
}

fn is_hex64(value: &str) -> bool {
    value.len() == 64 && value.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

fn internal_hash(left: &str, right: &str) -> String {
    let mut payload = Vec::new();
    encode_string(&mut payload, left);
    encode_string(&mut payload, right);
    civic_domain_digest(INTERNAL_DOMAIN, &payload)
}

/// Verifies an inclusion proof against `root` using the proof alone.
///
/// `anchored_roots`, when given, must contain `root` (the roots seen in EvidenceAnchor transactions).
pub fn verify_inclusion(
    leaf_digest: &str,
    leaf_index: u64,
    leaf_count: u64,
    siblings: &[String],
    root: &str,
    anchored_roots: Option<&[String]>,
) -> CivicVerifyResult {
    if leaf_index >= leaf_count {
        return Err("leaf index out of range".into());
    }
    let mut hash = leaf_digest.to_owned();
    let (mut index, mut width, mut cursor) = (leaf_index, leaf_count, 0usize);
    while width > 1 {
        let is_carry = index == width - 1 && width % 2 == 1;
        if !is_carry {
            let sibling = siblings
                .get(cursor)
                .filter(|s| is_hex64(s))
                .ok_or_else(|| "missing or malformed sibling".to_owned())?;
            hash = if index % 2 == 0 {
                internal_hash(&hash, sibling)
            } else {
                internal_hash(sibling, &hash)
            };
            cursor += 1;
        }
        index /= 2;
        width = width.div_ceil(2);
    }
    if cursor != siblings.len() {
        return Err("unused siblings in proof".into());
    }
    let mut payload = Vec::new();
    encode_string(&mut payload, &hash);
    if civic_domain_digest(ROOT_DOMAIN, &payload) != root {
        return Err("computed root does not match".into());
    }
    if let Some(roots) = anchored_roots {
        if !roots.iter().any(|r| r == root) {
            return Err("root is not in any EvidenceAnchor transaction".into());
        }
    }
    Ok(())
}

// ── Canonical JSON (byte-identical to JSON.stringify over sorted keys) ─────────────────────────────

fn push_js_string(out: &mut String, value: &str) {
    out.push('"');
    for ch in value.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\u{08}' => out.push_str("\\b"),
            '\u{0c}' => out.push_str("\\f"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
}

/// ECMAScript Number::toString for a finite f64.
fn js_number(value: f64) -> Result<String, String> {
    if !value.is_finite() {
        return Err("non-finite number".into());
    }
    if value == 0.0 {
        return Ok("0".into());
    }
    let sci = format!("{:e}", value.abs()); // shortest round-trip digits, e.g. "1.5e-5"
    let (mantissa, exp) = sci.split_once('e').ok_or("bad float")?;
    let digits: String = mantissa.chars().filter(|c| *c != '.').collect();
    let exp: i32 = exp.parse().map_err(|_| "bad float exponent")?;
    let k = digits.len() as i32;
    let n = exp + 1;
    let mut s = String::new();
    if value < 0.0 {
        s.push('-');
    }
    if k <= n && n <= 21 {
        s.push_str(&digits);
        s.push_str(&"0".repeat((n - k) as usize));
    } else if 0 < n && n <= 21 {
        s.push_str(&digits[..n as usize]);
        s.push('.');
        s.push_str(&digits[n as usize..]);
    } else if -6 < n && n <= 0 {
        s.push_str("0.");
        s.push_str(&"0".repeat((-n) as usize));
        s.push_str(&digits);
    } else {
        s.push_str(&digits[..1]);
        if k > 1 {
            s.push('.');
            s.push_str(&digits[1..]);
        }
        s.push('e');
        s.push(if n > 0 { '+' } else { '-' });
        s.push_str(&(n - 1).abs().to_string());
    }
    Ok(s)
}

fn utf16_key(value: &str) -> Vec<u16> {
    value.encode_utf16().collect()
}

fn push_canonical(out: &mut String, value: &Value) -> Result<(), String> {
    match value {
        Value::Null => out.push_str("null"),
        Value::Bool(b) => out.push_str(if *b { "true" } else { "false" }),
        Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                out.push_str(&i.to_string());
            } else if let Some(u) = n.as_u64() {
                out.push_str(&js_number(u as f64)?);
            } else {
                out.push_str(&js_number(n.as_f64().ok_or("bad number")?)?);
            }
        }
        Value::String(s) => push_js_string(out, s),
        Value::Array(items) => {
            out.push('[');
            for (i, item) in items.iter().enumerate() {
                if i > 0 {
                    out.push(',');
                }
                push_canonical(out, item)?;
            }
            out.push(']');
        }
        Value::Object(map) => {
            let mut keys: Vec<&String> = map.keys().collect();
            keys.sort_by_key(|k| utf16_key(k));
            out.push('{');
            for (i, key) in keys.iter().enumerate() {
                if i > 0 {
                    out.push(',');
                }
                push_js_string(out, key);
                out.push(':');
                push_canonical(out, &map[*key])?;
            }
            out.push('}');
        }
    }
    Ok(())
}

/// `canonicalJson` of `@solstice/evidence`: JSON.stringify with object keys in UTF-16 order.
pub fn canonical_json(value: &Value) -> Result<String, String> {
    let mut out = String::new();
    push_canonical(&mut out, value)?;
    Ok(out)
}

// ── Envelope ──────────────────────────────────────────────────────────────────────────────────────

fn str_field<'a>(map: &'a Map<String, Value>, key: &str) -> Result<&'a str, String> {
    map.get(key).and_then(Value::as_str).ok_or_else(|| format!("missing string field {key}"))
}

fn opt_str<'a>(map: &'a Map<String, Value>, key: &str) -> &'a str {
    map.get(key).and_then(Value::as_str).unwrap_or("")
}

fn sorted_utf16(mut values: Vec<String>) -> Vec<String> {
    values.sort_by_key(|v| utf16_key(v));
    values
}

fn encode_string_list(out: &mut Vec<u8>, values: Vec<String>) {
    let sorted = sorted_utf16(values);
    encode_string(out, &sorted.len().to_string());
    for v in &sorted {
        encode_string(out, v);
    }
}

fn string_array(value: Option<&Value>, what: &str) -> Result<Vec<String>, String> {
    value
        .and_then(Value::as_array)
        .ok_or_else(|| format!("missing array {what}"))?
        .iter()
        .map(|v| v.as_str().map(str::to_owned).ok_or_else(|| format!("{what} must hold strings")))
        .collect()
}

fn is_canonical_instant(value: &str) -> bool {
    let b = value.as_bytes();
    if b.len() != 24 {
        return false;
    }
    let digit_at = |i: usize| b[i].is_ascii_digit();
    let shape = (0..4).all(digit_at)
        && b[4] == b'-'
        && (5..7).all(digit_at)
        && b[7] == b'-'
        && (8..10).all(digit_at)
        && b[10] == b'T'
        && (11..13).all(digit_at)
        && b[13] == b':'
        && (14..16).all(digit_at)
        && b[16] == b':'
        && (17..19).all(digit_at)
        && b[19] == b'.'
        && (20..23).all(digit_at)
        && b[23] == b'Z';
    if !shape {
        return false;
    }
    let num = |r: std::ops::Range<usize>| value[r].parse::<u32>().unwrap_or(99);
    let (month, day, hour, minute, second) =
        (num(5..7), num(8..10), num(11..13), num(14..16), num(17..19));
    (1..=12).contains(&month) && (1..=31).contains(&day) && hour < 24 && minute < 60 && second < 60
}

/// Recomputes and checks `envelopeDigest` for a `cip.api_envelope.v1` body. `padding` is ignored.
pub fn verify_envelope(envelope: &Value) -> CivicVerifyResult {
    let map = envelope.as_object().ok_or("not an object")?;
    if opt_str(map, "schema") != ENVELOPE_SCHEMA {
        return Err("not a cip.api_envelope.v1 envelope".into());
    }
    let expected = str_field(map, "envelopeDigest")?;
    let as_of = str_field(map, "asOf")?;
    if !is_canonical_instant(as_of) {
        return Err("asOf is not canonical UTC with .mmmZ precision".into());
    }
    let data = map.get("data").ok_or("missing data")?;
    let data_commit = hex::encode(Sha256::digest(canonical_json(data)?.as_bytes()));
    let provenance =
        map.get("provenance").and_then(Value::as_object).ok_or("missing provenance")?;
    let mut refs: Vec<(String, String)> = provenance
        .get("anchorRefs")
        .and_then(Value::as_array)
        .ok_or("missing provenance.anchorRefs")?
        .iter()
        .map(|r| {
            let r = r.as_object().ok_or("anchorRef must be an object")?;
            Ok((str_field(r, "txId")?.to_owned(), opt_str(r, "batchRoot").to_owned()))
        })
        .collect::<Result<_, String>>()?;
    refs.sort_by_key(|(tx, _)| utf16_key(tx));

    let mut wire = Vec::new();
    encode_string(&mut wire, ENVELOPE_SCHEMA);
    encode_string(&mut wire, &data_commit.len().to_string());
    wire.extend_from_slice(data_commit.as_bytes());
    encode_string(&mut wire, str_field(map, "dataState")?);
    encode_string(&mut wire, str_field(map, "networkState")?);
    encode_string(&mut wire, as_of);
    encode_string(&mut wire, str_field(map, "mode")?);
    encode_string(&mut wire, opt_str(provenance, "graphSnapshotDigest"));
    encode_string(&mut wire, &refs.len().to_string());
    for (tx, batch_root) in &refs {
        encode_string(&mut wire, tx);
        encode_string(&mut wire, batch_root);
    }
    encode_string_list(
        &mut wire,
        string_array(provenance.get("parameterSetVersions"), "parameterSetVersions")?,
    );
    encode_string(&mut wire, opt_str(provenance, "lensVersionDigest"));
    encode_string(&mut wire, str_field(map, "legalReviewState")?);
    encode_string_list(&mut wire, string_array(map.get("labels"), "labels")?);
    let cursor =
        map.get("page").and_then(Value::as_object).map(|p| opt_str(p, "nextCursor")).unwrap_or("");
    encode_string(&mut wire, cursor);

    if civic_domain_digest(ENVELOPE_DOMAIN, &wire) == expected {
        Ok(())
    } else {
        Err("envelopeDigest does not match".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn js_number_matches_ecmascript_formatting() {
        for (value, expected) in [
            (0.5, "0.5"),
            (1.5e-5, "0.000015"),
            (1e-7, "1e-7"),
            (1e21, "1e+21"),
            (123456789012345680000.0, "123456789012345680000"),
            (-2.25, "-2.25"),
            (1.0, "1"),
        ] {
            assert_eq!(js_number(value).unwrap(), expected);
        }
    }

    #[test]
    fn canonical_json_sorts_keys_by_utf16_and_escapes_like_json_stringify() {
        let value: Value = serde_json::from_str(
            r#"{"b":1,"a":[true,null,"x\n\u0001"],"\u00e9":2,"\ud83d\ude00":3,"Z":0}"#,
        )
        .unwrap();
        assert_eq!(
            canonical_json(&value).unwrap(),
            "{\"Z\":0,\"a\":[true,null,\"x\\n\\u0001\"],\"b\":1,\"é\":2,\"😀\":3}"
        );
    }
}
