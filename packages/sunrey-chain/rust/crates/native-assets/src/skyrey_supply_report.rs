//! Per-epoch SkyRey supply reports (emission, burns by category, held, released).

use serde::Serialize;

use crate::emit_epoch::SKYREY_EPOCH_CAP_DEVELOPMENT;
use crate::registry::NativeAssetId;
use crate::skyrey_emission_schedule::{
    is_skyrey_testnet_emission_parameter_set, skyrey_testnet_cumulative_caps_through,
    skyrey_testnet_epoch_cap,
};
use crate::state::{NativeAssetLedger, SkyReyBurnCategory, SkyReyEpochAggregate};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SkyReyEpochSupplyReport {
    pub epoch: u64,
    pub epoch_cap: String,
    pub parameter_set_version: String,
    pub emitted: String,
    pub burned_holder: String,
    pub burned_reversal: String,
    pub burned_protocol_sink: String,
    pub held: String,
    pub released: String,
    pub circulating: String,
    pub cumulative_cap_headroom: String,
    pub legal_review_state: &'static str,
}

impl NativeAssetLedger {
    pub fn refresh_skyrey_epoch_supply_snapshot(&mut self) {
        if !self.registry.skyrey_active_in_registry() {
            return;
        }
        let epoch = self.skyrey_last_emitted_epoch;
        if epoch == 0 {
            return;
        }
        let supply = self.supply(NativeAssetId::SkyReyCoin);
        let aggregate = self.skyrey_epoch_aggregates.entry(epoch).or_default();
        aggregate.held = supply.locked;
        aggregate.circulating = supply.circulating;
    }

    pub fn record_skyrey_burn(
        &mut self,
        category: crate::state::SkyReyBurnCategory,
        quantity: u128,
        epoch: u64,
    ) {
        if epoch == 0 {
            return;
        }
        let aggregate = self.skyrey_epoch_aggregates.entry(epoch).or_default();
        match category {
            crate::state::SkyReyBurnCategory::HolderBurn => {
                aggregate.burned_holder = aggregate.burned_holder.saturating_add(quantity);
            }
            crate::state::SkyReyBurnCategory::Reversal => {
                aggregate.burned_reversal = aggregate.burned_reversal.saturating_add(quantity);
            }
            crate::state::SkyReyBurnCategory::ProtocolSink => {
                aggregate.burned_protocol_sink =
                    aggregate.burned_protocol_sink.saturating_add(quantity);
            }
        }
        self.refresh_skyrey_epoch_supply_snapshot();
    }

    pub fn finalize_skyrey_epoch_emission(&mut self, epoch: u64, emitted: u128) {
        let supply = self.supply(NativeAssetId::SkyReyCoin);
        let aggregate = SkyReyEpochAggregate {
            emitted,
            released: supply.circulating,
            held: supply.locked,
            circulating: supply.circulating,
            ..SkyReyEpochAggregate::default()
        };
        self.skyrey_epoch_aggregates.insert(epoch, aggregate);
    }

    pub fn skyrey_epoch_supply_reports(&self) -> Vec<SkyReyEpochSupplyReport> {
        if !self.registry.skyrey_active_in_registry() {
            return Vec::new();
        }
        let mut epochs: Vec<u64> = self.skyrey_epoch_issuances.keys().copied().collect();
        epochs.sort_unstable();
        let mut cumulative_emitted = 0u128;
        let mut reports = Vec::with_capacity(epochs.len());
        for epoch in epochs {
            let issuance = &self.skyrey_epoch_issuances[&epoch];
            cumulative_emitted = cumulative_emitted.saturating_add(issuance.total_quantity);
            let aggregate =
                self.skyrey_epoch_aggregates.get(&epoch).cloned().unwrap_or_else(|| {
                    SkyReyEpochAggregate {
                        emitted: issuance.total_quantity,
                        released: issuance.total_quantity,
                        ..SkyReyEpochAggregate::default()
                    }
                });
            let cumulative_cap_max =
                if is_skyrey_testnet_emission_parameter_set(&issuance.parameter_set_version) {
                    skyrey_testnet_cumulative_caps_through(&issuance.parameter_set_version, epoch)
                        .unwrap_or(0)
                } else {
                    SKYREY_EPOCH_CAP_DEVELOPMENT.saturating_mul(u128::from(epoch))
                };
            let cumulative_cap = cumulative_cap_max.saturating_sub(cumulative_emitted);
            let epoch_cap =
                if is_skyrey_testnet_emission_parameter_set(&issuance.parameter_set_version) {
                    skyrey_testnet_epoch_cap(&issuance.parameter_set_version, epoch)
                        .map(|c| c.to_string())
                        .unwrap_or_else(|_| "0".to_string())
                } else {
                    SKYREY_EPOCH_CAP_DEVELOPMENT.to_string()
                };
            reports.push(SkyReyEpochSupplyReport {
                epoch,
                epoch_cap,
                parameter_set_version: issuance.parameter_set_version.clone(),
                emitted: issuance.total_quantity.to_string(),
                burned_holder: aggregate.burned_holder.to_string(),
                burned_reversal: aggregate.burned_reversal.to_string(),
                burned_protocol_sink: aggregate.burned_protocol_sink.to_string(),
                held: aggregate.held.to_string(),
                released: aggregate.released.to_string(),
                circulating: aggregate.circulating.to_string(),
                cumulative_cap_headroom: cumulative_cap.to_string(),
                legal_review_state: "RESEARCH_REQUIRED",
            });
        }
        reports
    }

    pub fn skyrey_burns_public(&self) -> serde_json::Value {
        let mut rows = Vec::new();
        for rec in self.burns.values() {
            if rec.asset_id != NativeAssetId::SkyReyCoin {
                continue;
            }
            rows.push(serde_json::json!({
                "record_id": rec.record_id,
                "holder": rec.holder,
                "quantity": rec.quantity.to_string(),
                "height": rec.height,
                "burn_category": rec
                    .skyrey_burn_category
                    .map(|c| c.as_str())
                    .unwrap_or("UNSPECIFIED"),
                "emission_epoch": rec.skyrey_emission_epoch.unwrap_or(0),
            }));
        }
        serde_json::json!({
            "asset_id": "SKYREY_COIN",
            "categories": SkyReyBurnCategory::ALL.iter().map(|c| c.as_str()).collect::<Vec<_>>(),
            "burns": rows,
            "legal_review_state": "RESEARCH_REQUIRED",
        })
    }
}
