//! SkyRey WISE emission inputs and score-blind computation (Wave 2 testnet).
//! CIP I1: no civic scores, measures, lens outputs, ranks, gaps, or indices.

mod civic_settlement_root;
mod emission_computation;
mod emit_epoch_v2;
mod i1_surface;
#[cfg(test)]
mod metamorphic;
mod settled_work;

pub use civic_settlement_root::{
    CivicSettlementRootPayload, CIVIC_SETTLEMENT_ROOT_DOMAIN, CIVIC_SETTLEMENT_ROOT_PAYLOAD_TAG,
};
pub use emission_computation::{
    compute_emission_computation, compute_emission_minor, EmissionComputation, EmissionShare,
};
pub use emit_epoch_v2::{
    AssertEmitEpochV2Payload, EmitEpochV2Payload, EMIT_EPOCH_PAYLOAD_TAG_V2,
    EMIT_EPOCH_TX_VERSION_V2,
};
pub use settled_work::{
    total_settled_work_minor, SettledClaimWork, SettledVerifierWork, SettledWork,
};

pub use i1_surface::field_name_violates_i1;
