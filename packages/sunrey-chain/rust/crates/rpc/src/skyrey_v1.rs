//! SkyRey `/v1/skyrey/*` public reads (Wave 9 P9.6). Score-blind; no civic measures.

use std::sync::Mutex;

use serde_json::{json, Value};
use sunrey_node::LocalNode;

fn simulation_envelope(data: Value) -> Value {
    json!({
        "state": {
            "dataState": "SIMULATION_FIXTURE",
            "networkState": "simulation",
            "testCoinLabel": "NON_PRODUCTION_TEST_COINS",
        },
        "data": data,
    })
}

fn not_found() -> (&'static str, Value) {
    ("404 Not Found", simulation_envelope(json!({ "error": "NOT_FOUND" })))
}

pub fn dispatch_skyrey_v1(
    node: &Mutex<LocalNode>,
    method: &str,
    path: &str,
) -> Option<(&'static str, Value)> {
    if method != "GET" || !path.starts_with("/v1/skyrey") {
        return None;
    }

    let profile = match node.lock() {
        Ok(guard) => {
            let network_id = guard.status().network_id;
            if network_id.contains("testnet") {
                "testnet"
            } else {
                "simulation"
            }
        }
        Err(_) => "simulation",
    };

    let data_state = if profile == "testnet" { "TESTNET" } else { "SIMULATION_FIXTURE" };

    let wrap = |data: Value| -> Value {
        json!({
            "state": {
                "dataState": data_state,
                "networkState": profile,
                "testCoinLabel": "NON_PRODUCTION_TEST_COINS",
            },
            "data": data,
        })
    };

    if path == "/v1/skyrey/asset" {
        return Some(match node.lock() {
            Ok(guard) => match guard.native_assets() {
                Ok(assets) => {
                    let supply = assets.supply(sunrey_native_assets::NativeAssetId::SkyReyCoin);
                    (
                        "200 OK",
                        wrap(json!({
                            "asset_id": "SKYREY_COIN",
                            "ticker_status": "NOT_ASSIGNED",
                            "supply": {
                                "genesis": "0",
                                "issued": supply.issued.to_string(),
                                "burned": supply.burned.to_string(),
                                "circulating": supply.circulating.to_string(),
                                "locked": supply.locked.to_string(),
                                "reconciliation": "EXACT",
                            },
                            "legal_review_state": "RESEARCH_REQUIRED",
                        })),
                    )
                }
                Err(_) => not_found(),
            },
            Err(_) => ("500 Internal Server Error", wrap(json!({ "error": "NOT_READY" }))),
        });
    }

    if path == "/v1/skyrey/epochs" {
        return Some(match node.lock() {
            Ok(guard) => match guard.native_assets() {
                Ok(assets) => {
                    let items: Vec<Value> = assets
                        .skyrey_epoch_supply_reports()
                        .into_iter()
                        .map(|row| {
                            json!({
                                "epoch": row.epoch.to_string(),
                                "cap_e_minor": row.epoch_cap,
                                "wise_score_w_e": "0",
                                "emitted_e_minor": row.emitted,
                                "settlement_root_hex": "",
                                "emit_epoch_tx_id": null,
                                "parameter_set_version": row.parameter_set_version,
                                "legal_review_state": "RESEARCH_REQUIRED",
                            })
                        })
                        .collect();
                    (
                        "200 OK",
                        wrap(json!({
                            "items": items,
                            "legal_review_state": "RESEARCH_REQUIRED",
                        })),
                    )
                }
                Err(_) => not_found(),
            },
            Err(_) => ("500 Internal Server Error", wrap(json!({ "error": "NOT_READY" }))),
        });
    }

    if let Some(epoch) = path.strip_prefix("/v1/skyrey/epochs/") {
        if epoch.chars().all(|c| c.is_ascii_digit()) && !epoch.is_empty() {
            return Some(match node.lock() {
                Ok(guard) => match guard.native_assets() {
                    Ok(assets) => {
                        let items: Vec<Value> = assets
                            .skyrey_epoch_supply_reports()
                            .into_iter()
                            .filter(|row| row.epoch.to_string() == epoch)
                            .map(|row| {
                                json!({
                                    "epoch": row.epoch.to_string(),
                                    "cap_e_minor": row.epoch_cap,
                                    "wise_score_w_e": "0",
                                    "emitted_e_minor": row.emitted,
                                    "settlement_root_hex": "",
                                    "emit_epoch_tx_id": null,
                                    "parameter_set_version": row.parameter_set_version,
                                    "legal_review_state": "RESEARCH_REQUIRED",
                                })
                            })
                            .collect();
                        if items.is_empty() {
                            not_found()
                        } else {
                            ("200 OK", wrap(items[0].clone()))
                        }
                    }
                    Err(_) => not_found(),
                },
                Err(_) => ("500 Internal Server Error", wrap(json!({ "error": "NOT_READY" }))),
            });
        }
    }

    if path.strip_prefix("/v1/skyrey/settlement-roots/").is_some() {
        return Some(not_found());
    }

    if let Some(epoch) = path.strip_prefix("/v1/skyrey/vouchers/keys/") {
        return Some((
            "200 OK",
            wrap(json!({
                "epoch": epoch,
                "key_certificates_hex": [],
                "legal_review_state": "RESEARCH_REQUIRED",
            })),
        ));
    }

    if let Some(digest) = path.strip_prefix("/v1/skyrey/vouchers/spent/") {
        if digest.len() == 64 && digest.chars().all(|c| c.is_ascii_hexdigit()) {
            let spent = match node.lock() {
                Ok(guard) => match guard.native_assets() {
                    Ok(assets) => {
                        let lower = digest.to_ascii_lowercase();
                        let mut found = false;
                        for epoch in 1..=assets.skyrey_last_emitted_epoch.max(1) {
                            if let Some(pool) = assets.skyrey_voucher_pool(epoch) {
                                for serial in &pool.spent_serial_digests {
                                    if hex::encode(serial).eq_ignore_ascii_case(&lower) {
                                        found = true;
                                        break;
                                    }
                                }
                            }
                            if found {
                                break;
                            }
                        }
                        found
                    }
                    Err(_) => {
                        return Some(not_found());
                    }
                },
                Err(_) => {
                    return Some((
                        "500 Internal Server Error",
                        wrap(json!({ "error": "NOT_READY" })),
                    ));
                }
            };
            return Some((
                "200 OK",
                wrap(json!({
                    "serial_digest_hex": digest.to_ascii_lowercase(),
                    "spent": spent,
                    "legal_review_state": "RESEARCH_REQUIRED",
                })),
            ));
        }
    }

    if path == "/v1/skyrey/authorities" {
        return Some(match node.lock() {
            Ok(guard) => match guard.native_assets() {
                Ok(assets) => {
                    let keys: Vec<String> =
                        assets.skyrey_settlement_authorities.values().map(hex::encode).collect();
                    (
                        "200 OK",
                        wrap(json!({
                            "settlement_authority_public_keys_hex": keys,
                            "legal_review_state": "RESEARCH_REQUIRED",
                        })),
                    )
                }
                Err(_) => not_found(),
            },
            Err(_) => ("500 Internal Server Error", wrap(json!({ "error": "NOT_READY" }))),
        });
    }

    if path.starts_with("/v1/skyrey/anchors/") {
        return Some(not_found());
    }

    if path == "/v1/skyrey/markets" {
        return Some((
            "200 OK",
            wrap(json!({
                "markets": [],
                "testnet_only": true,
                "legal_review_state": "RESEARCH_REQUIRED",
            })),
        ));
    }

    Some(not_found())
}
