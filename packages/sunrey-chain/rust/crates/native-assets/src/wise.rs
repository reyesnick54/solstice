//! WISE (Work Integrity Scaled Emission) — integer and Q32.32 paths only.

use crate::emit_epoch::{
    SKYREY_TESTNET_PARAMETER_SET_VERSION, SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
};
use crate::error::AssetError;

pub const WISE_PHI_SCALE_PPM: u128 = 1_000_000;
pub const Q32_SCALE: i128 = 1i128 << 32;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct WiseParameterSet {
    pub cap_e: u128,
    /// \(\phi\) in parts-per-million (500_000 = 50%).
    pub phi_minor_ppm: u64,
    /// P2.1 — minimum blocks between settlement anchor and matching `EMIT_EPOCH`.
    pub emission_delay_blocks: u64,
    /// Challenge-hold duration in blocks (parameter-set specific).
    pub challenge_window_blocks: u64,
    /// When non-zero, settlement anchors require `height >= epoch * blocks_per_epoch`.
    pub blocks_per_epoch: u64,
}

pub fn validate_ascii_epoch_label(label: &str) -> Result<(), AssetError> {
    if label.is_empty() {
        return Err(AssetError::StatelessInvalid);
    }
    for byte in label.bytes() {
        let ok = matches!(byte, b'a'..=b'z' | b'0'..=b'9' | b'.' | b'_' | b':' | b'-');
        if !ok {
            return Err(AssetError::StatelessInvalid);
        }
    }
    Ok(())
}

pub fn work_minor_to_w_q32(work_minor: u128) -> Result<i128, AssetError> {
    let max = (i128::MAX as u128) >> 32;
    if work_minor > max {
        return Err(AssetError::Overflow);
    }
    Ok((work_minor as i128) << 32)
}

pub fn w_q32_to_work_minor(w_q32: i128) -> Result<u128, AssetError> {
    if w_q32 < 0 || w_q32 & (Q32_SCALE - 1) != 0 {
        return Err(AssetError::StatelessInvalid);
    }
    Ok((w_q32 >> 32) as u128)
}

/// \(E_e = \min(Cap_e,\lfloor \phi \cdot W_e \rfloor)\) with \(\phi\) in ppm and \(W_e\) from `w_q32`.
pub fn wise_emission_total(w_q32: i128, params: &WiseParameterSet) -> Result<u128, AssetError> {
    if w_q32 < 0 {
        return Err(AssetError::StatelessInvalid);
    }
    let work_minor = w_q32_to_work_minor(w_q32)?;
    if work_minor == 0 {
        return Ok(0);
    }
    let scaled =
        work_minor.checked_mul(u128::from(params.phi_minor_ppm)).ok_or(AssetError::Overflow)?;
    let uncapped = scaled / WISE_PHI_SCALE_PPM;
    Ok(core::cmp::min(uncapped, params.cap_e))
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WiseContributionShare {
    pub epoch_pseudonym: String,
    pub delta_r_minor: u128,
    pub quantity: u128,
}

fn validate_contribution_rows(contributions: &[(String, u128)]) -> Result<u128, AssetError> {
    if contributions.is_empty() {
        return Err(AssetError::StatelessInvalid);
    }
    let mut work_total = 0u128;
    for (pseudonym, delta) in contributions {
        validate_ascii_epoch_label(pseudonym)?;
        if *delta == 0 {
            return Err(AssetError::StatelessInvalid);
        }
        work_total = work_total.checked_add(*delta).ok_or(AssetError::Overflow)?;
    }
    Ok(work_total)
}

/// Legacy testnet v2 split: floor shares then assign spare units in pseudonym sort order (replay only).
pub fn wise_split_legacy_v2(
    contributions: &[(String, u128)],
    emission_total: u128,
) -> Result<Vec<WiseContributionShare>, AssetError> {
    if emission_total == 0 {
        if contributions.iter().any(|(_, d)| *d > 0) {
            return Err(AssetError::StatelessInvalid);
        }
        return Ok(Vec::new());
    }
    let work_total = validate_contribution_rows(contributions)?;
    let mut sorted: Vec<(String, u128)> = contributions.to_vec();
    sorted.sort_by(|a, b| a.0.cmp(&b.0));
    let mut assigned = 0u128;
    let mut floors: Vec<(String, u128, u128)> = Vec::with_capacity(sorted.len());
    for (pseudonym, delta) in &sorted {
        let product = emission_total.checked_mul(*delta).ok_or(AssetError::Overflow)?;
        let floor = product / work_total;
        assigned = assigned.checked_add(floor).ok_or(AssetError::Overflow)?;
        floors.push((pseudonym.clone(), *delta, floor));
    }
    let mut remainder = emission_total.checked_sub(assigned).ok_or(AssetError::Overflow)?;
    let mut out: Vec<WiseContributionShare> = Vec::with_capacity(floors.len());
    for (pseudonym, delta, floor) in floors {
        let extra = if remainder > 0 {
            remainder -= 1;
            1
        } else {
            0
        };
        let quantity = floor.checked_add(extra).ok_or(AssetError::Overflow)?;
        out.push(WiseContributionShare {
            epoch_pseudonym: pseudonym,
            delta_r_minor: delta,
            quantity,
        });
    }
    Ok(out)
}

/// True largest-remainder split: floor proportional shares, then one spare unit each to the top
/// `(E * c_k mod C)` remainders, ties broken by ascending pseudonym (byte order).
pub fn wise_split(
    contributions: &[(String, u128)],
    emission_total: u128,
) -> Result<Vec<WiseContributionShare>, AssetError> {
    if emission_total == 0 {
        if contributions.iter().any(|(_, d)| *d > 0) {
            return Err(AssetError::StatelessInvalid);
        }
        return Ok(Vec::new());
    }
    let work_total = validate_contribution_rows(contributions)?;
    let mut sorted: Vec<(String, u128)> = contributions.to_vec();
    sorted.sort_by(|a, b| a.0.cmp(&b.0));
    let mut assigned = 0u128;
    struct Row {
        pseudonym: String,
        delta: u128,
        floor: u128,
        remainder: u128,
    }
    let mut rows: Vec<Row> = Vec::with_capacity(sorted.len());
    for (pseudonym, delta) in sorted {
        let product = emission_total.checked_mul(delta).ok_or(AssetError::Overflow)?;
        let floor = product / work_total;
        let remainder = product % work_total;
        assigned = assigned.checked_add(floor).ok_or(AssetError::Overflow)?;
        rows.push(Row { pseudonym, delta, floor, remainder });
    }
    let spare = emission_total.checked_sub(assigned).ok_or(AssetError::Overflow)?;
    if spare as usize > rows.len() {
        return Err(AssetError::StatelessInvalid);
    }
    let mut extras = vec![0u128; rows.len()];
    if spare > 0 {
        let mut order: Vec<usize> = (0..rows.len()).collect();
        order.sort_by(|&i, &j| {
            let rem = rows[j].remainder.cmp(&rows[i].remainder);
            if rem != core::cmp::Ordering::Equal {
                rem
            } else {
                rows[i].pseudonym.cmp(&rows[j].pseudonym)
            }
        });
        for idx in order.into_iter().take(spare as usize) {
            extras[idx] = 1;
        }
    }
    let out = rows
        .into_iter()
        .enumerate()
        .map(|(index, row)| {
            let quantity = row.floor.checked_add(extras[index]).ok_or(AssetError::Overflow)?;
            Ok(WiseContributionShare {
                epoch_pseudonym: row.pseudonym,
                delta_r_minor: row.delta,
                quantity,
            })
        })
        .collect::<Result<Vec<_>, AssetError>>()?;
    Ok(out)
}

pub fn wise_split_for_parameter_set(
    parameter_set_version: &str,
    contributions: &[(String, u128)],
    emission_total: u128,
) -> Result<Vec<WiseContributionShare>, AssetError> {
    match parameter_set_version {
        SKYREY_TESTNET_PARAMETER_SET_VERSION => wise_split_legacy_v2(contributions, emission_total),
        SKYREY_TESTNET_PARAMETER_SET_VERSION_V3 => wise_split(contributions, emission_total),
        _ => Err(AssetError::UnauthorizedIssuance),
    }
}

#[cfg(kani)]
mod kani_emission {
    use super::*;

    #[kani::proof]
    fn proof_wise_emission_no_overflow_respects_cap() {
        let work_minor: u128 = kani::any();
        let cap_e: u128 = kani::any();
        let phi: u64 = kani::any();
        kani::assume(work_minor > 0 && work_minor <= 64);
        kani::assume(cap_e > 0 && cap_e <= 1_000_000);
        kani::assume(phi > 0 && phi <= 1_000_000);
        let params = WiseParameterSet {
            cap_e,
            phi_minor_ppm: phi,
            emission_delay_blocks: 1,
            challenge_window_blocks: 1,
            blocks_per_epoch: 0,
        };
        let w_q32 = work_minor_to_w_q32(work_minor).expect("work in range");
        let emission = wise_emission_total(w_q32, &params).expect("emission ok");
        let uncapped = work_minor.saturating_mul(u128::from(phi)) / WISE_PHI_SCALE_PPM;
        assert!(emission <= cap_e);
        assert!(emission <= uncapped);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn vectors_dir() -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../tests/vectors/wise")
    }

    #[test]
    fn wise_emission_matches_fixture_math() {
        let params = WiseParameterSet {
            cap_e: 2_000_000,
            phi_minor_ppm: 500_000,
            emission_delay_blocks: 1,
            challenge_window_blocks: 10,
            blocks_per_epoch: 0,
        };
        let w = work_minor_to_w_q32(1_000_000).unwrap();
        assert_eq!(wise_emission_total(w, &params).unwrap(), 500_000);
    }

    #[test]
    fn wise_vector_suite_matches_rust() {
        let suite_path = vectors_dir().join("suite.json");
        let raw = std::fs::read_to_string(suite_path).expect("wise vector suite");
        let suite: serde_json::Value = serde_json::from_str(&raw).expect("parse suite");
        let cases = suite.get("cases").and_then(|v| v.as_array()).expect("cases array");
        for case in cases {
            let id = case.get("id").and_then(|v| v.as_str()).unwrap_or("?");
            let version = case
                .get("parameterSetVersion")
                .and_then(|v| v.as_str())
                .unwrap_or(SKYREY_TESTNET_PARAMETER_SET_VERSION_V3);
            let emission_total: u128 = case
                .get("emissionTotal")
                .and_then(|v| v.as_str())
                .unwrap_or("0")
                .parse()
                .unwrap_or_else(|_| panic!("emissionTotal for {id}"));
            let contributions: Vec<(String, u128)> = case
                .get("contributions")
                .and_then(|v| v.as_array())
                .expect("contributions")
                .iter()
                .map(|row| {
                    let pseudonym =
                        row.get("epochPseudonym").and_then(|v| v.as_str()).unwrap().to_string();
                    let delta: u128 =
                        row.get("deltaRMinor").and_then(|v| v.as_str()).unwrap().parse().unwrap();
                    (pseudonym, delta)
                })
                .collect();
            let shares =
                wise_split_for_parameter_set(version, &contributions, emission_total).unwrap();
            let expected: Vec<u128> = case
                .get("quantitiesMinor")
                .and_then(|v| v.as_array())
                .expect("quantitiesMinor")
                .iter()
                .map(|v| v.as_str().unwrap().parse().unwrap())
                .collect();
            assert_eq!(
                shares.iter().map(|s| s.quantity).collect::<Vec<_>>(),
                expected,
                "case {id}"
            );
            assert_eq!(
                shares.iter().map(|s| s.epoch_pseudonym.clone()).collect::<Vec<_>>(),
                case.get("pseudonymsOrdered")
                    .and_then(|v| v.as_array())
                    .expect("pseudonymsOrdered")
                    .iter()
                    .map(|v| v.as_str().unwrap().to_string())
                    .collect::<Vec<_>>(),
                "pseudonym order for {id}"
            );
        }
    }

    #[test]
    fn v2_legacy_replay_differs_from_v3_on_skewed_weights() {
        let contribs =
            vec![("a".to_string(), 1u128), ("b".to_string(), 1u128), ("c".to_string(), 98u128)];
        let legacy = wise_split_legacy_v2(&contribs, 10).unwrap();
        let modern = wise_split(&contribs, 10).unwrap();
        assert_ne!(
            legacy.iter().map(|s| s.quantity).collect::<Vec<_>>(),
            modern.iter().map(|s| s.quantity).collect::<Vec<_>>(),
        );
        let uppercase = vec![("ver.A".to_string(), 1u128)];
        assert!(wise_split(&uppercase, 10).is_err());
    }
}
