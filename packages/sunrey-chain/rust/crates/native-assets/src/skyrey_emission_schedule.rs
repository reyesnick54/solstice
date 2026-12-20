//! SkyRey testnet emission parameter sets and declining epoch cap schedule (testnet v3).

use crate::error::AssetError;
use crate::wise::WiseParameterSet;

pub const SKYREY_TESTNET_PARAMETER_SET_VERSION_V2: &str = "skyrey.emission.params.testnet.v2";
pub const SKYREY_TESTNET_PARAMETER_SET_VERSION_V3: &str = "skyrey.emission.params.testnet.v3";

/// Active testnet emission parameters for new settlements and epochs.
pub const SKYREY_TESTNET_ACTIVE_PARAMETER_SET_VERSION: &str = SKYREY_TESTNET_PARAMETER_SET_VERSION_V3;

pub const SKYREY_TESTNET_V3_CAP_INITIAL_MINOR: u128 = 10_000_000_000_000;
pub const SKYREY_TESTNET_V3_CAP_FLOOR_MINOR: u128 = 100_000_000_000;
pub const SKYREY_TESTNET_V3_DECAY_NUM: u64 = 99;
pub const SKYREY_TESTNET_V3_DECAY_DEN: u64 = 100;
pub const SKYREY_TESTNET_V3_DECAY_PERIOD_EPOCHS: u64 = 52;

pub const SKYREY_TESTNET_V3_PHI_MINOR_PPM: u64 = 500_000;
pub const SKYREY_TESTNET_V3_EMISSION_DELAY_BLOCKS: u64 = 1;

pub const SKYREY_TESTNET_V3_EMIT_EPOCH_TX_VERSION: u32 = 2;
pub const SKYREY_TESTNET_V3_EMIT_EPOCH_PAYLOAD_TAG: &str = "NativeAssetEmitEpochV2";
pub const SKYREY_TESTNET_V3_SETTLEMENT_ANCHOR_TAG: &str = "SkyReySettlementAnchorV1";
pub const SKYREY_TESTNET_V3_WISE_SPLIT_RULE_ID: &str =
    "skyrey.wise.split.largest_remainder_by_pseudonym.v1";

/// Frozen v3 golden digest (canonical JSON without `contentSha256`; see fixture).
pub const SKYREY_TESTNET_V3_FROZEN_CONTENT_SHA256: &str =
    "d546928760f1e64aeee35972c66ac392838f69e38e0a54068cd7b5785d92aaf6";

/// Fixed testnet epoch cap for historical replay (`testnet.v2` only).
pub const SKYREY_TESTNET_V2_EPOCH_CAP: u128 = SKYREY_TESTNET_V3_CAP_INITIAL_MINOR;

/// Order of operations for `Cap_e` (1-based epoch index `e`):
/// 1. `steps = (e - 1) / decay_period_epochs` (integer division).
/// 2. `c = cap_initial_minor`.
/// 3. Repeat `steps` times: `c = (c * decay_num) / decay_den` (floor each step).
/// 4. `Cap_e = max(cap_floor_minor, c)`.
pub fn skyrey_testnet_v3_epoch_cap(epoch: u64) -> Result<u128, AssetError> {
    if epoch == 0 {
        return Err(AssetError::StatelessInvalid);
    }
    let steps = (epoch - 1) / SKYREY_TESTNET_V3_DECAY_PERIOD_EPOCHS;
    let mut cap = SKYREY_TESTNET_V3_CAP_INITIAL_MINOR;
    for _ in 0..steps {
        cap = cap
            .checked_mul(u128::from(SKYREY_TESTNET_V3_DECAY_NUM))
            .ok_or(AssetError::Overflow)?
            / u128::from(SKYREY_TESTNET_V3_DECAY_DEN);
    }
    Ok(core::cmp::max(cap, SKYREY_TESTNET_V3_CAP_FLOOR_MINOR))
}

pub fn skyrey_testnet_cumulative_epoch_caps_through(epoch: u64) -> Result<u128, AssetError> {
    if epoch == 0 {
        return Ok(0);
    }
    let mut sum = 0u128;
    for e in 1..=epoch {
        sum = sum
            .checked_add(skyrey_testnet_epoch_cap(
                SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
                e,
            )?)
            .ok_or(AssetError::Overflow)?;
    }
    Ok(sum)
}

pub fn skyrey_testnet_epoch_cap(parameter_set_version: &str, epoch: u64) -> Result<u128, AssetError> {
    match parameter_set_version {
        SKYREY_TESTNET_PARAMETER_SET_VERSION_V2 => {
            if epoch == 0 {
                return Err(AssetError::StatelessInvalid);
            }
            Ok(SKYREY_TESTNET_V2_EPOCH_CAP)
        }
        SKYREY_TESTNET_PARAMETER_SET_VERSION_V3 => skyrey_testnet_v3_epoch_cap(epoch),
        _ => Err(AssetError::UnauthorizedIssuance),
    }
}

pub fn skyrey_testnet_cumulative_caps_through(
    parameter_set_version: &str,
    epoch: u64,
) -> Result<u128, AssetError> {
    if epoch == 0 {
        return Ok(0);
    }
    let mut sum = 0u128;
    for e in 1..=epoch {
        sum = sum
            .checked_add(skyrey_testnet_epoch_cap(parameter_set_version, e)?)
            .ok_or(AssetError::Overflow)?;
    }
    Ok(sum)
}

pub fn is_skyrey_testnet_emission_parameter_set(parameter_set_version: &str) -> bool {
    parameter_set_version == SKYREY_TESTNET_PARAMETER_SET_VERSION_V2
        || parameter_set_version == SKYREY_TESTNET_PARAMETER_SET_VERSION_V3
}

pub fn wise_parameter_set_for_epoch(
    parameter_set_version: &str,
    epoch: u64,
) -> Result<WiseParameterSet, AssetError> {
    let cap_e = skyrey_testnet_epoch_cap(parameter_set_version, epoch)?;
    let (phi_minor_ppm, emission_delay_blocks) = match parameter_set_version {
        SKYREY_TESTNET_PARAMETER_SET_VERSION_V2 | SKYREY_TESTNET_PARAMETER_SET_VERSION_V3 => (
            SKYREY_TESTNET_V3_PHI_MINOR_PPM,
            SKYREY_TESTNET_V3_EMISSION_DELAY_BLOCKS,
        ),
        _ => return Err(AssetError::UnauthorizedIssuance),
    };
    Ok(WiseParameterSet {
        cap_e,
        phi_minor_ppm,
        emission_delay_blocks,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use sha2::{Digest, Sha256};

    #[test]
    fn v3_frozen_golden_hash_unchanged() {
        let canonical = r#"{"capFloorMinor":"100000000000","capInitialMinor":"10000000000000","challengeWindowBlocks":"1209600","decayDen":"100","decayNum":"99","decayPeriodEpochs":"52","emissionDelayBlocks":"1","emitEpochPayloadTag":"NativeAssetEmitEpochV2","emitEpochTxVersion":2,"frozen":true,"parameterSetVersion":"skyrey.emission.params.testnet.v3","phiMinorPpm":"500000","settlementAnchorTag":"SkyReySettlementAnchorV1","testnetBlockIntervalMs":"1000","wiseSplitRuleId":"skyrey.wise.split.largest_remainder_by_pseudonym.v1"}"#;
        let digest = hex::encode(Sha256::digest(canonical.as_bytes()));
        assert_eq!(digest, SKYREY_TESTNET_V3_FROZEN_CONTENT_SHA256);
    }

    #[test]
    fn v3_epoch_cap_schedule_matches_fixture_vector() {
        let fixture = include_str!(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../../fixtures/protocol/skyrey-epoch-cap-schedule-520.json"
        ));
        let parsed: serde_json::Value = serde_json::from_str(fixture).expect("fixture json");
        let schedule = parsed["schedule"].as_array().expect("schedule array");
        assert_eq!(schedule.len(), 520);
        for row in schedule {
            let epoch = row[0].as_u64().unwrap();
            let cap = row[1].as_str().unwrap().parse::<u128>().unwrap();
            assert_eq!(
                skyrey_testnet_v3_epoch_cap(epoch).unwrap(),
                cap,
                "epoch {epoch}"
            );
        }
        let cumulative: u128 = parsed["cumulativeCapThrough520"]
            .as_str()
            .unwrap()
            .parse()
            .unwrap();
        assert_eq!(
            skyrey_testnet_cumulative_epoch_caps_through(520).unwrap(),
            cumulative
        );
    }

    #[test]
    fn emit_above_cap_e_rejected_via_wise() {
        use crate::wise::{wise_emission_total, work_minor_to_w_q32};
        let params = wise_parameter_set_for_epoch(SKYREY_TESTNET_PARAMETER_SET_VERSION_V3, 1).unwrap();
        let huge_work = work_minor_to_w_q32(params.cap_e * 4).unwrap();
        let emission = wise_emission_total(huge_work, &params).unwrap();
        assert_eq!(emission, params.cap_e);
        assert!(emission < params.cap_e * 4);
    }
}