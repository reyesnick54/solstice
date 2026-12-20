//! CIP I1 forbidden field-name fragments for score-blind emission surfaces.

const FORBIDDEN: &[&str] = &["score", "measure", "lens", "rank", "gap", "index"];

pub fn field_name_violates_i1(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    FORBIDDEN.iter().any(|frag| lower.contains(frag))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allowed_emission_field_names_pass_i1_surface() {
        for name in [
            "epoch_id",
            "work_units_minor",
            "verifier_pseudonym",
            "emission_minor",
            "settlement_root_digest",
        ] {
            assert!(!field_name_violates_i1(name), "{name}");
        }
    }

    #[test]
    fn forbidden_fragments_are_detected() {
        assert!(field_name_violates_i1("civic_score"));
        assert!(field_name_violates_i1("lens_output"));
        assert!(field_name_violates_i1("country_rank"));
    }
}
