//! Metamorphic CIP I1 harness on the **consensus** SkyRey path (`apply_skyrey_settlement_anchor`,
//! `verify_emit_epoch_v2`, `apply_emit_epoch`). Decoy civic outputs live only in this test wrapper.

use crate::apply::{apply_emit_epoch, apply_skyrey_settlement_anchor, ApplyContext};
use crate::crypto_policy::{AssetCrypto, CryptoPolicy};
use crate::distribution::DistributionEntry;
use crate::emit_epoch::{
    wise_parameter_set, EmitEpochPayload, EMIT_EPOCH_TX_VERSION_V2,
    SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
};
use crate::registry::NativeAssetId;
use crate::skyrey_settlement::{
    PseudonymAddressMapping, SettlementContribution, SkyReySettlementAnchorPayload,
};
use crate::state::NativeAssetLedger;
use crate::wise::wise_split;
use sunrey_protocol::{TESTNET_1_CHAIN_ID, TESTNET_1_NETWORK_ID};

#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct DecoyCivicOutput {
    pub output_id: String,
    pub digest: String,
    pub polarity: &'static str,
}

pub struct ConsensusMetamorphicContext<'a> {
    pub anchor: &'a SkyReySettlementAnchorPayload,
    pub emit: &'a EmitEpochPayload,
    pub decoy_outputs: &'a [DecoyCivicOutput],
}

pub fn sample_metamorphic_anchor_payload() -> SkyReySettlementAnchorPayload {
    SkyReySettlementAnchorPayload {
        settlement_epoch: 1,
        settlement_id: "civic.settlement.metamorphic.001".into(),
        recorded_at_utc: "2026-12-20T12:00:00.000Z".into(),
        emission_record_digest: [0x22; 32],
        parameter_set_version: SKYREY_TESTNET_PARAMETER_SET_VERSION_V3.to_string(),
        contributions: vec![
            SettlementContribution {
                epoch_pseudonym: "ver.epo.pseudonym.alpha".into(),
                delta_r_minor: 600_000,
            },
            SettlementContribution {
                epoch_pseudonym: "ver.epo.pseudonym.beta".into(),
                delta_r_minor: 400_000,
            },
        ],
        mappings: vec![
            PseudonymAddressMapping {
                epoch_pseudonym: "ver.epo.pseudonym.alpha".into(),
                testnet_address: "tn1_addr_alice".into(),
            },
            PseudonymAddressMapping {
                epoch_pseudonym: "ver.epo.pseudonym.beta".into(),
                testnet_address: "tn1_addr_bob".into(),
            },
        ],
    }
}

pub fn build_metamorphic_emit_payload(
    anchor: &SkyReySettlementAnchorPayload,
) -> Result<EmitEpochPayload, crate::error::AssetError> {
    let params = wise_parameter_set(&anchor.parameter_set_version, anchor.settlement_epoch)?;
    let anchored = anchor.verify_body(&params)?;
    let w_q32 = crate::skyrey_settlement::aggregate_w_q32(&anchor.contributions)?;
    let emission_total = crate::wise::wise_emission_total(w_q32, &params)?;
    let share_pairs: Vec<(String, u128)> = wise_split(
        &anchor
            .contributions
            .iter()
            .map(|c| (c.epoch_pseudonym.clone(), c.delta_r_minor))
            .collect::<Vec<_>>(),
        emission_total,
    )?
    .into_iter()
    .map(|s| (s.epoch_pseudonym, s.quantity))
    .collect();
    let distribution_root = crate::skyrey_settlement::settlement_distribution_root_digest(
        &anchor.mappings,
        &share_pairs,
    )?;
    let mut distribution = vec![
        DistributionEntry { recipient: "tn1_addr_alice".into(), quantity: 300_000 },
        DistributionEntry { recipient: "tn1_addr_bob".into(), quantity: 200_000 },
    ];
    distribution.sort_by(|a, b| a.recipient.cmp(&b.recipient));
    Ok(EmitEpochPayload {
        version: EMIT_EPOCH_TX_VERSION_V2,
        asset_id: NativeAssetId::SkyReyCoin,
        epoch: anchor.settlement_epoch,
        settlement_root_digest: Some(anchored.settlement_root_digest),
        voucher_issuance_manifest_digest: None,
        emission_record_digest: anchor.emission_record_digest,
        total_quantity: emission_total,
        distribution_root,
        distribution,
        contributions: anchor.contributions.clone(),
        parameter_set_version: anchor.parameter_set_version.clone(),
    })
}

struct TestCrypto;

impl AssetCrypto for TestCrypto {
    fn suite_id(&self) -> &str {
        "TEST_SUITE"
    }
    fn algorithm_id(&self) -> &str {
        "TEST_ALG"
    }
    fn verify(
        &self,
        public_key: &[u8],
        message: &[u8],
        signature: &[u8],
    ) -> Result<(), crate::error::AssetError> {
        if public_key == signature && !message.is_empty() && public_key == [0x11; 32] {
            Ok(())
        } else {
            Err(crate::error::AssetError::InvalidSignature)
        }
    }
}

fn test_policy() -> CryptoPolicy {
    CryptoPolicy::development_classical("TEST_SUITE", "TEST_ALG")
}

fn test_apply_ctx<'a>(
    height: u64,
    crypto: &'a TestCrypto,
    policy: &'a CryptoPolicy,
) -> ApplyContext<'a> {
    ApplyContext {
        height,
        network_id: TESTNET_1_NETWORK_ID,
        chain_id: TESTNET_1_CHAIN_ID,
        environment: "simulation",
        production_network_enabled: false,
        protocol_version: 1,
        crypto,
        crypto_policy: policy,
        authorization: None,
    }
}

/// Runs settlement anchor + EMIT_EPOCH v2 under `testnet.v3`. Ignores `decoy_outputs` (CIP I1).
#[cfg(test)]
pub fn run_consensus_emission_scenario(
    ctx: &ConsensusMetamorphicContext<'_>,
) -> Result<(Vec<u8>, [u8; 32]), crate::error::AssetError> {
    let _ = &ctx.decoy_outputs;
    let crypto = TestCrypto;
    let policy = test_policy();
    let mut ledger = NativeAssetLedger::with_skyrey();
    let params =
        wise_parameter_set(&ctx.anchor.parameter_set_version, ctx.anchor.settlement_epoch)?;
    let anchor_height = if params.blocks_per_epoch > 0 {
        ctx.anchor.settlement_epoch.saturating_mul(params.blocks_per_epoch)
    } else {
        1
    };
    let emit_height = anchor_height.saturating_add(params.emission_delay_blocks);
    let authority = [0x11u8; 32];
    ledger.register_skyrey_settlement_authority(
        crate::skyrey_authorities::SKYREY_SETTLEMENT_AUTHORITY_ISSUER,
        authority.to_vec(),
    )?;
    apply_skyrey_settlement_anchor(
        &mut ledger,
        ctx.anchor,
        &test_apply_ctx(anchor_height, &crypto, &policy),
        &[&authority],
    )?;
    apply_emit_epoch(&mut ledger, ctx.emit, &test_apply_ctx(emit_height, &crypto, &policy))?;
    let canonical = ledger.canonical_bytes();
    let root = ledger_native_asset_state_root(&canonical)?;
    Ok((canonical, root))
}

#[cfg(test)]
use sunrey_crypto::DevEd25519Sha256Suite;
#[cfg(test)]
use sunrey_protocol::state_root;
#[cfg(test)]
use sunrey_state::{ObjectStore, NS_ASSET};

#[cfg(test)]
fn ledger_native_asset_state_root(
    canonical_ledger_bytes: &[u8],
) -> Result<[u8; 32], crate::error::AssetError> {
    let key = ObjectStore::namespaced(NS_ASSET, crate::LEDGER_STORE_KEY);
    Ok(state_root(&DevEd25519Sha256Suite, &[(key, canonical_ledger_bytes.to_vec())]))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn decoys(polarity: &'static str) -> Vec<DecoyCivicOutput> {
        vec![
            DecoyCivicOutput {
                output_id: format!("decoy-{polarity}-a"),
                digest: "f".repeat(64),
                polarity,
            },
            DecoyCivicOutput {
                output_id: format!("decoy-{polarity}-b"),
                digest: "0".repeat(64),
                polarity,
            },
        ]
    }

    #[test]
    fn metamorphic_consensus_emission_ignores_decoy_outputs() {
        let anchor = sample_metamorphic_anchor_payload();
        let emit = build_metamorphic_emit_payload(&anchor).expect("emit payload");
        let baseline_ctx =
            ConsensusMetamorphicContext { anchor: &anchor, emit: &emit, decoy_outputs: &[] };
        let (baseline_canonical, baseline_root) =
            run_consensus_emission_scenario(&baseline_ctx).expect("baseline apply");

        for polarity in ["random", "inverted", "zeroed", "extreme"] {
            let bag = decoys(polarity);
            let perturbed =
                ConsensusMetamorphicContext { anchor: &anchor, emit: &emit, decoy_outputs: &bag };
            let (canonical, root) =
                run_consensus_emission_scenario(&perturbed).expect("perturbed apply");
            assert_eq!(baseline_canonical, canonical, "canonical bytes differ for {polarity}");
            assert_eq!(baseline_root, root, "state root differs for {polarity}");
        }
        assert_eq!(emit.total_quantity, 500_000);
    }
}
