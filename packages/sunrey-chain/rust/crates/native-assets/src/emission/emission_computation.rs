//! WISE emission arithmetic: E_e = min(Cap_e, floor(phi_ppm * W_e / 1_000_000)).

use super::settled_work::{total_settled_work_minor, SettledWork};

const PPM_DENOMINATOR: u128 = 1_000_000;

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

pub fn compute_emission_minor(work_units_minor: u128, cap_minor: u128, phi_ppm: u128) -> u128 {
    if work_units_minor == 0 || phi_ppm == 0 {
        return 0;
    }
    let raw = work_units_minor
        .saturating_mul(phi_ppm)
        .saturating_div(PPM_DENOMINATOR);
    raw.min(cap_minor)
}

fn sorted_verifier_entries(settled: &SettledWork) -> Vec<(String, u128)> {
    let mut rows = Vec::new();
    for claim in &settled.claims {
        for verifier in &claim.verifiers {
            if verifier.work_minor > 0 {
                rows.push((verifier.verifier_pseudonym.clone(), verifier.work_minor));
            }
        }
    }
    rows.sort_by(|a, b| a.0.cmp(&b.0));
    rows
}

pub fn allocate_emission_shares(emission_minor: u128, settled: &SettledWork) -> Vec<EmissionShare> {
    let work_total = total_settled_work_minor(settled);
    if emission_minor == 0 || work_total == 0 {
        return Vec::new();
    }
    let entries = sorted_verifier_entries(settled);
    let mut shares = Vec::with_capacity(entries.len());
    let mut allocated = 0u128;
    for (index, (recipient, work_minor)) in entries.iter().enumerate() {
        let quantity = if index + 1 == entries.len() {
            emission_minor.saturating_sub(allocated)
        } else {
            let qty = emission_minor
                .saturating_mul(*work_minor)
                .saturating_div(work_total);
            allocated = allocated.saturating_add(qty);
            qty
        };
        shares.push(EmissionShare {
            recipient: recipient.clone(),
            quantity,
        });
    }
    shares
}

pub fn compute_emission_computation(
    settled: &SettledWork,
    cap_minor: u128,
    phi_ppm: u128,
) -> EmissionComputation {
    let work_units_minor = total_settled_work_minor(settled);
    let emission_minor = compute_emission_minor(work_units_minor, cap_minor, phi_ppm);
    let shares = allocate_emission_shares(emission_minor, settled);
    EmissionComputation {
        epoch_id: settled.epoch_id.clone(),
        work_units_minor,
        cap_minor,
        phi_ppm,
        emission_minor,
        shares,
    }
}