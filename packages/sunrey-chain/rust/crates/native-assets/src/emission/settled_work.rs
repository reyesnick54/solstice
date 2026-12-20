//! Gate settlement work aggregates for WISE (score-blind, CIP I1).

/// # I1 compile-time guard
///
/// ```compile_fail
/// use sunrey_native_assets::emission::SettledWork;
/// let _ = SettledWork {
///     epoch_id: String::new(),
///     settlement_root_digest: [0u8; 32],
///     claims: vec![],
///     civic_score: 0u128,
/// };
/// ```
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SettledVerifierWork {
    pub verifier_pseudonym: String,
    pub work_minor: u128,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SettledClaimWork {
    pub claim_id: String,
    pub verifiers: Vec<SettledVerifierWork>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SettledWork {
    pub epoch_id: String,
    pub settlement_root_digest: [u8; 32],
    pub claims: Vec<SettledClaimWork>,
}

pub fn total_settled_work_minor(settled: &SettledWork) -> u128 {
    let mut sum = 0u128;
    for claim in &settled.claims {
        for verifier in &claim.verifiers {
            if verifier.work_minor > 0 {
                sum = sum.saturating_add(verifier.work_minor);
            }
        }
    }
    sum
}
