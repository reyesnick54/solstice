//! WISE (Work Integrity Scaled Emission) — integer and Q32.32 paths only.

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

/// Deterministic proportional split with largest-remainder on sorted pseudonyms.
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
    if contributions.is_empty() {
        return Err(AssetError::StatelessInvalid);
    }
    let mut sorted: Vec<(String, u128)> = contributions.to_vec();
    sorted.sort_by(|a, b| a.0.cmp(&b.0));
    for (_, d) in &sorted {
        if *d == 0 {
            return Err(AssetError::StatelessInvalid);
        }
    }
    let work_total: u128 = sorted
        .iter()
        .try_fold(0u128, |acc, (_, d)| acc.checked_add(*d))
        .ok_or(AssetError::Overflow)?;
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

#[cfg(test)]
mod tests {
    use super::*;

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
}
