//! Metamorphic score-blindness harness (decoy civic outputs never read).

use super::emission_computation::{compute_emission_computation, EmissionComputation};
use super::settled_work::SettledWork;

#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct DecoyCivicOutput {
    pub output_id: String,
    pub digest: String,
    pub polarity: &'static str,
}

#[allow(dead_code)] // exercised by in-crate I1 metamorphic unit tests
pub struct EmissionMetamorphicContext<'a> {
    pub settled: &'a SettledWork,
    pub cap_minor: u128,
    pub phi_ppm: u128,
    pub decoy_outputs: &'a [DecoyCivicOutput],
}

#[allow(dead_code)]
pub fn run_work_indexed_emission(ctx: &EmissionMetamorphicContext<'_>) -> EmissionComputation {
    let _ = ctx.decoy_outputs;
    compute_emission_computation(ctx.settled, ctx.cap_minor, ctx.phi_ppm)
        .expect("fixture emission")
}

#[allow(dead_code)]
pub fn emission_computation_fingerprint(computation: &EmissionComputation) -> u64 {
    use std::collections::hash_map::DefaultHasher;
    use std::hash::{Hash, Hasher};
    let mut h = DefaultHasher::new();
    computation.epoch_id.hash(&mut h);
    computation.work_units_minor.hash(&mut h);
    computation.cap_minor.hash(&mut h);
    computation.phi_ppm.hash(&mut h);
    computation.emission_minor.hash(&mut h);
    for share in &computation.shares {
        share.recipient.hash(&mut h);
        share.quantity.hash(&mut h);
    }
    h.finish()
}

#[cfg(test)]
mod tests {
    use super::super::settled_work::{SettledClaimWork, SettledVerifierWork};
    use super::*;

    fn sample_settled() -> SettledWork {
        SettledWork {
            epoch_id: "civic.epoch.fixture.002".to_string(),
            settlement_root_digest: [0u8; 32],
            claims: vec![
                SettledClaimWork {
                    claim_id: "civic.claim.fixture.101".to_string(),
                    verifiers: vec![
                        SettledVerifierWork {
                            verifier_pseudonym: "ver.epo.pseudonym.a".to_string(),
                            work_minor: 2_500_000,
                        },
                        SettledVerifierWork {
                            verifier_pseudonym: "ver.epo.pseudonym.b".to_string(),
                            work_minor: 1_500_000,
                        },
                        SettledVerifierWork {
                            verifier_pseudonym: "ver.epo.pseudonym.c".to_string(),
                            work_minor: 1_000_000,
                        },
                    ],
                },
                SettledClaimWork {
                    claim_id: "civic.claim.fixture.102".to_string(),
                    verifiers: vec![SettledVerifierWork {
                        verifier_pseudonym: "ver.epo.pseudonym.d".to_string(),
                        work_minor: 3_000_000,
                    }],
                },
            ],
        }
    }

    #[test]
    fn metamorphic_emission_ignores_decoy_outputs() {
        let settled = sample_settled();
        let cap = 10_000_000_000_000u128;
        let phi = 750_000u128;
        let baseline = run_work_indexed_emission(&EmissionMetamorphicContext {
            settled: &settled,
            cap_minor: cap,
            phi_ppm: phi,
            decoy_outputs: &[],
        });
        let decoys = vec![
            DecoyCivicOutput {
                output_id: "decoy-random".to_string(),
                digest: "a".repeat(64),
                polarity: "random",
            },
            DecoyCivicOutput {
                output_id: "decoy-inverted".to_string(),
                digest: "b".repeat(64),
                polarity: "inverted",
            },
            DecoyCivicOutput {
                output_id: "decoy-zeroed".to_string(),
                digest: "0".repeat(64),
                polarity: "zeroed",
            },
        ];
        let perturbed = run_work_indexed_emission(&EmissionMetamorphicContext {
            settled: &settled,
            cap_minor: cap,
            phi_ppm: phi,
            decoy_outputs: &decoys,
        });
        assert_eq!(baseline.emission_minor, 6_000_000);
        assert_eq!(baseline.emission_minor, perturbed.emission_minor);
        assert_eq!(baseline.shares, perturbed.shares);
        assert_eq!(
            emission_computation_fingerprint(&baseline),
            emission_computation_fingerprint(&perturbed)
        );
    }
}
