//! WISE emission arithmetic routed through `crate::wise` (score-blind I1).

use super::settled_work::{total_settled_work_minor, SettledWork};
use crate::error::AssetError;
use crate::wise::{
    validate_ascii_epoch_label, wise_emission_total, wise_split, work_minor_to_w_q32, WiseParameterSet,
};

/// # I1 compile-time guard
///
/// ```compile_fail
/// use sunrey_native_assets::emission::EmissionComputation;
/// let _ = EmissionComputation {
///     epoch_id: String::new(),
///     work_units_minor: 0,
///     cap_minor: 0,
///     phi_ppm: 0,
///     emission_minor: 0,
///     shares: vec![],
///     civic_measure: 0u128,
/// };
/// ```
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EmissionShare {
    pub recipient: String,
    pub quantity: u128,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EmissionComputation {
    pub epoch_id: String,
    pub work_units_minor: u128,
    pub cap_minor: u128,
    pub phi_ppm: u128,
    pub emission_minor: u128,
    pub shares: Vec<EmissionShare>,
}

pub fn compute_emission_minor(
    work_units_minor: u128,
    cap_minor: u128,
    phi_ppm: u128,
) -> Result<u128, AssetError> {
    if work_units_minor == 0 || phi_ppm == 0 {
        return Ok(0);
    }
    if phi_ppm > u128::from(u64::MAX) {
        return Err(AssetError::StatelessInvalid);
    }
    let w_q32 = work_minor_to_w_q32(work_units_minor)?;
    let params = WiseParameterSet {
        cap_e: cap_minor,
        phi_minor_ppm: phi_ppm as u64,
        emission_delay_blocks: 0,
    };
    wise_emission_total(w_q32, &params)
}

fn aggregated_verifier_pairs(settled: &SettledWork) -> Result<Vec<(String, u128)>, AssetError> {
    let mut merged: std::collections::BTreeMap<String, u128> = std::collections::BTreeMap::new();
    for claim in &settled.claims {
        for verifier in &claim.verifiers {
            if verifier.work_minor > 0 {
                validate_ascii_epoch_label(&verifier.verifier_pseudonym)?;
                let entry = merged.entry(verifier.verifier_pseudonym.clone()).or_insert(0);
                *entry = entry
                    .checked_add(verifier.work_minor)
                    .ok_or(AssetError::Overflow)?;
            }
        }
    }
    Ok(merged.into_iter().collect())
}

pub fn allocate_emission_shares(
    emission_minor: u128,
    settled: &SettledWork,
) -> Result<Vec<EmissionShare>, AssetError> {
    let work_total = total_settled_work_minor(settled);
    if emission_minor == 0 || work_total == 0 {
        return Ok(Vec::new());
    }
    let pairs = aggregated_verifier_pairs(settled)?;
    let shares = wise_split(&pairs, emission_minor)?;
    Ok(shares
        .into_iter()
        .map(|row| EmissionShare {
            recipient: row.epoch_pseudonym,
            quantity: row.quantity,
        })
        .collect())
}

pub fn compute_emission_computation(
    settled: &SettledWork,
    cap_minor: u128,
    phi_ppm: u128,
) -> Result<EmissionComputation, AssetError> {
    let work_units_minor = total_settled_work_minor(settled);
    let emission_minor = compute_emission_minor(work_units_minor, cap_minor, phi_ppm)?;
    let shares = allocate_emission_shares(emission_minor, settled)?;
    Ok(EmissionComputation {
        epoch_id: settled.epoch_id.clone(),
        work_units_minor,
        cap_minor,
        phi_ppm,
        emission_minor,
        shares,
    })
}