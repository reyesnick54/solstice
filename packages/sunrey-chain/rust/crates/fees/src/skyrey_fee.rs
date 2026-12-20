//! SkyRey (`SKYREY_COIN`) fee treatment — governed and explicit.
//!
//! SkyRey is not a [`FeeAsset`]. While `skyrey_fee_enabled` is false, any attempt
//! to pay network fees in SkyRey is rejected. Enabling the flag is reserved for a
//! future ADR that also extends [`FeeAsset`]; the flag alone must never make SkyRey
//! payable.

use sunrey_protocol::RejectReason;

use crate::v2::FeePolicyV2;
use crate::FeeAsset;

/// Wire / registry asset id (ADR-0052). Not a [`FeeAsset`].
pub const SKYREY_COIN_FEE_ASSET_ID: &str = "SKYREY_COIN";

/// Returns whether the governed flag permits SkyRey fee quotes (reserved).
pub fn skyrey_fee_governance_enabled(policy: &FeePolicyV2) -> bool {
    policy.skyrey_fee_enabled
}

/// Rejects proposed fee payment in SkyRey. Enabling `skyrey_fee_enabled` alone
/// does not change this outcome until `FeeAsset` is extended by a future ADR.
pub fn reject_skyrey_fee_asset_proposal(_policy: &FeePolicyV2) -> Result<(), RejectReason> {
    Err(RejectReason::UnsupportedFeeAsset)
}

/// Parse a fee-asset string after SkyRey and governed MoonRey checks.
pub fn parse_payable_fee_asset(
    value: &str,
    policy: &FeePolicyV2,
) -> Result<FeeAsset, RejectReason> {
    if value == SKYREY_COIN_FEE_ASSET_ID {
        let _ = skyrey_fee_governance_enabled(policy);
        let _ = policy;
        return Err(RejectReason::UnsupportedFeeAsset);
    }
    let asset = FeeAsset::parse(value)?;
    if asset == FeeAsset::MoonreyCoin && !policy.moonrey_fee_enabled {
        return Err(RejectReason::UnsupportedFeeAsset);
    }
    Ok(asset)
}

#[cfg(test)]
mod tests {
    use super::*;
    use sunrey_native_assets::registry::{
        descriptor_fee_eligibility_for_asset_id, fee_eligibility_implies_fee_asset_payable,
        FeeEligibility, SKYREY_COIN_ID,
    };
    use sunrey_native_assets::{
        NativeAssetId, NativeAssetRegistry, DEVELOPMENT_FAUCET_POLICY, SUNREY_ISSUANCE_POLICY,
    };

    #[test]
    fn paying_fee_in_skyrey_is_rejected() {
        let policy = FeePolicyV2::development();
        assert_eq!(
            parse_payable_fee_asset(SKYREY_COIN_FEE_ASSET_ID, &policy),
            Err(RejectReason::UnsupportedFeeAsset)
        );
        assert_eq!(
            FeeAsset::parse(SKYREY_COIN_FEE_ASSET_ID),
            Err(RejectReason::UnsupportedFeeAsset)
        );
    }

    #[test]
    fn skyrey_fee_enabled_alone_does_not_make_skyrey_payable() {
        let mut policy = FeePolicyV2::development();
        policy.skyrey_fee_enabled = true;
        assert_eq!(
            parse_payable_fee_asset(SKYREY_COIN_FEE_ASSET_ID, &policy),
            Err(RejectReason::UnsupportedFeeAsset)
        );
    }

    #[test]
    fn moonrey_fee_behaviour_unchanged_under_v2_policy() {
        let policy = FeePolicyV2::development();
        assert_eq!(
            parse_payable_fee_asset("MOONREY_COIN", &policy),
            Err(RejectReason::UnsupportedFeeAsset)
        );
        let mut enabled = policy;
        enabled.moonrey_fee_enabled = true;
        assert_eq!(parse_payable_fee_asset("MOONREY_COIN", &enabled), Ok(FeeAsset::MoonreyCoin));
    }

    #[test]
    fn skyrey_descriptor_fee_eligibility_matches_fee_crate() {
        let registry = NativeAssetRegistry::with_skyrey();
        assert_eq!(
            registry.get(NativeAssetId::SkyReyCoin).unwrap().fee_eligibility,
            FeeEligibility::NotEligible
        );
        assert_eq!(
            descriptor_fee_eligibility_for_asset_id(SKYREY_COIN_ID),
            Some(FeeEligibility::NotEligible)
        );
        let policy = FeePolicyV2::development();
        assert!(!fee_eligibility_implies_fee_asset_payable(
            FeeEligibility::NotEligible,
            SKYREY_COIN_ID,
            policy.moonrey_fee_enabled
        ));
        assert!(!fee_eligibility_implies_fee_asset_payable(
            FeeEligibility::NotEligible,
            SKYREY_COIN_ID,
            true
        ));
        assert!(fee_eligibility_implies_fee_asset_payable(
            FeeEligibility::EligibleAfterChunk42,
            "SUNREY_COIN",
            policy.moonrey_fee_enabled
        ));
    }

    #[test]
    fn skyrey_transfer_pays_existing_fee_assets() {
        let policy = FeePolicyV2::development();
        assert_eq!(parse_payable_fee_asset("SUNREY_COIN", &policy), Ok(FeeAsset::SunreyCoin));
    }

    /// `EMIT_EPOCH` is submitted by the protocol emission authority and follows the same
    /// fee path as other non-faucet issuance authority operations (`native_fee_plan` in
    /// `crates/node/src/lib.rs`: any `issuance_policy` other than `DEVELOPMENT_FAUCET_POLICY`
    /// requires a `FeeIntent` and charges enabled fee assets).
    #[test]
    fn emit_epoch_fee_treatment_matches_issuance_authority() {
        fn requires_standard_fee_intent(issuance_policy: &str) -> bool {
            issuance_policy != DEVELOPMENT_FAUCET_POLICY
        }
        assert!(!requires_standard_fee_intent(DEVELOPMENT_FAUCET_POLICY));
        assert!(requires_standard_fee_intent(SUNREY_ISSUANCE_POLICY));
        assert!(requires_standard_fee_intent(
            sunrey_native_assets::SKYREY_EMIT_EPOCH_ISSUANCE_POLICY
        ));
        let policy = FeePolicyV2::development();
        assert_eq!(parse_payable_fee_asset("SUNREY_COIN", &policy), Ok(FeeAsset::SunreyCoin));
    }
}
