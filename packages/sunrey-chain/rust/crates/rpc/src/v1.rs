//! Versioned public/read RPC surface.
//!
//! Privileged routes belong on VALIDATOR_RPC / ADMIN_RPC planes.

use std::sync::Mutex;

use serde_json::{json, Value};
use sunrey_node::LocalNode;
use sunrey_protocol::{environment_for_network, observe, FinalitySource, TransactionFinality};

use crate::{
    block_by_height, skyrey_v1, status_json, submit, tx_lookup, wallet_account, wallet_fee_estimate,
};

fn observation_states(node: &Mutex<LocalNode>) -> (Value, Value) {
    match node.lock() {
        Ok(guard) => {
            let status = guard.status();
            let network_state = json!({
                "network_id": status.network_id,
                "chain_id": status.chain_id,
                "environment": status.environment,
                "height": status.height,
                "mainnet_active": false,
                "production_network_enabled": false,
            });
            let data_state =
                if status.network_id.contains("mainnet") { "UNAVAILABLE" } else { "SIMULATED" };
            (network_state, json!(data_state))
        }
        Err(_) => (json!({"error": "NOT_READY"}), json!("UNAVAILABLE")),
    }
}

pub fn wrap_v1_response(node: &Mutex<LocalNode>, data: Value) -> Value {
    let (network_state, data_state) = observation_states(node);
    json!({
        "dataState": data_state,
        "networkState": network_state,
        "data": data,
    })
}

pub fn dispatch_v1(
    node: &Mutex<LocalNode>,
    method: &str,
    path: &str,
    query: &str,
    body: &str,
) -> Option<(&'static str, Value)> {
    let route = path.split('?').next().unwrap_or(path);
    if let Some(skyrey) = skyrey_v1::dispatch_skyrey_v1(node, method, route) {
        return Some(skyrey);
    }
    let inner = match (method, route) {
        ("GET", "/v1/chain/status")
        | ("GET", "/v1/network/status")
        | ("GET", "/v1/network/phase") => Some(network_status(node)),
        ("GET", "/v1/health") | ("GET", "/v1/ready") => Some((
            "200 OK",
            json!({"ok": true, "environment": "simulation", "plane": "PUBLIC_RPC"}),
        )),
        ("GET", "/v1/chain/blocks") => Some(latest_block(node)),
        (method, path) if path.starts_with("/v1/chain/blocks/") => {
            let _ = method;
            Some(block_by_height(node, &path["/v1/chain/blocks/".len()..]))
        }
        ("GET", "/v1/transactions") => {
            Some(("200 OK", json!({"items": [], "note": "query by /v1/transactions/{id}"})))
        }
        ("GET", path) if path.starts_with("/v1/transactions/") => {
            Some(tx_with_finality(node, &path["/v1/transactions/".len()..]))
        }
        ("POST", "/v1/transactions") => Some(submit(node, body)),
        ("GET", path) if path.starts_with("/v1/accounts/") => {
            Some(wallet_account(node, &path["/v1/accounts/".len()..]))
        }
        ("GET", "/v1/assets") => Some(list_assets(node)),
        ("GET", "/v1/fees/estimate") => {
            Some(wallet_fee_estimate(node, &format!("/wallet/fee-estimate?{query}")))
        }
        ("GET", "/v1/validators") => Some(validators_json(node)),
        ("GET", "/v1/validator/status") => Some(validator_status(node)),
        ("GET", "/v1/metrics") => Some(metrics_json(node)),
        ("GET", "/v1/explorer") => Some(("200 OK", explorer_projection(node))),
        ("GET", "/v1/monetary/burns") => Some(monetary_burns(node)),
        ("GET", "/v1/monetary/supply/skyrey/epochs") => Some(skyrey_epoch_supply(node)),
        ("GET", "/v1/monetary/emission/skyrey/testnet") => Some(skyrey_testnet_emission_params()),
        ("GET", "/v1/monetary/emission/skyrey/cap") => Some(skyrey_epoch_cap(node, query)),
        _ if route.starts_with("/v1/") => {
            Some(("404 Not Found", json!({"error": "NOT_FOUND", "api": "v1"})))
        }
        _ => None,
    };
    inner.map(|(status, payload)| {
        if payload.get("dataState").is_some() && payload.get("networkState").is_some() {
            (status, payload)
        } else {
            (status, wrap_v1_response(node, payload))
        }
    })
}

fn network_status(node: &Mutex<LocalNode>) -> (&'static str, Value) {
    let (status, mut payload) = status_json(node);
    if let Some(obj) = payload.as_object_mut() {
        let network_id = obj.get("network_id").and_then(Value::as_str).unwrap_or("");
        let environment =
            environment_for_network(network_id).map(|env| env.as_str()).unwrap_or("LOCAL");
        obj.insert("apiVersion".into(), json!("v1"));
        obj.insert("networkEnvironment".into(), json!(environment));
        obj.insert("mainnetActive".into(), json!(false));
        obj.insert("productionNetworkEnabled".into(), json!(false));
        obj.insert(
            "finality".into(),
            json!({
                "model": "BFT_COMMIT_CERTIFICATE",
                "localObservationIsNotFinality": true,
                "statuses": [
                    TransactionFinality::Pending.as_str(),
                    TransactionFinality::Included.as_str(),
                    TransactionFinality::Finalized.as_str(),
                    TransactionFinality::Failed.as_str(),
                ],
            }),
        );
    }
    (status, payload)
}

fn latest_block(node: &Mutex<LocalNode>) -> (&'static str, Value) {
    let height = match node.lock() {
        Ok(guard) => guard.status().height,
        Err(_) => return ("500 Internal Server Error", json!({"error": "NOT_READY"})),
    };
    if height == 0 {
        return ("200 OK", json!({"height": 0, "items": [], "environment": "simulation"}));
    }
    block_by_height(node, &height.to_string())
}

fn tx_with_finality(node: &Mutex<LocalNode>, id: &str) -> (&'static str, Value) {
    match node.lock() {
        Ok(guard) => {
            if guard.queue_contains(id) {
                let observed = observe(id, FinalitySource::Mempool, None);
                return (
                    "200 OK",
                    json!({
                        "tx_id": id,
                        "status": observed.status.as_str(),
                        "source": observed.source.as_str(),
                        "local_observation_is_not_finality": observed.local_observation_is_not_finality,
                    }),
                );
            }
        }
        Err(_) => return ("500 Internal Server Error", json!({"error": "NOT_READY"})),
    }
    let (status, mut payload) = tx_lookup(node, id);
    if status.starts_with('2') {
        if let Some(obj) = payload.as_object_mut() {
            let height = obj.get("height").and_then(Value::as_u64);
            let observed = observe(id, FinalitySource::LocalBlockObservation, height);
            obj.insert("status".into(), json!(observed.status.as_str()));
            obj.insert("source".into(), json!(observed.source.as_str()));
            obj.insert(
                "local_observation_is_not_finality".into(),
                json!(observed.local_observation_is_not_finality),
            );
            obj.insert(
                "note".into(),
                json!("INCLUDED is a local observation; FINALIZED requires a commit certificate"),
            );
        }
    }
    (status, payload)
}

fn list_assets(node: &Mutex<LocalNode>) -> (&'static str, Value) {
    match node.lock() {
        Ok(guard) => match guard.native_assets() {
            Ok(assets) => {
                let mut payload = assets.registry.list_public();
                if let Some(obj) = payload.as_object_mut() {
                    obj.insert("environment".into(), json!("simulation"));
                    obj.insert("tickerStatus".into(), json!("NOT_ASSIGNED"));
                }
                ("200 OK", payload)
            }
            Err(_) => ("404 Not Found", json!({"error": "NOT_FOUND"})),
        },
        Err(_) => ("500 Internal Server Error", json!({"error": "NOT_READY"})),
    }
}

fn validators_json(node: &Mutex<LocalNode>) -> (&'static str, Value) {
    match node.lock() {
        Ok(guard) => (
            "200 OK",
            json!({
                "network_id": guard.status().network_id,
                "producer": guard.status().producer,
                "items": [],
                "note": "validator set is protocol-owned; this is a public read projection",
            }),
        ),
        Err(_) => ("500 Internal Server Error", json!({"error": "NOT_READY"})),
    }
}

fn validator_status(node: &Mutex<LocalNode>) -> (&'static str, Value) {
    let (status, mut payload) = status_json(node);
    if let Some(obj) = payload.as_object_mut() {
        obj.insert("plane".into(), json!("VALIDATOR_RPC"));
    }
    (status, payload)
}

fn metrics_json(node: &Mutex<LocalNode>) -> (&'static str, Value) {
    match node.lock() {
        Ok(guard) => {
            let status = guard.status();
            (
                "200 OK",
                json!({
                    "block_height": status.height,
                    "mempool_size": status.queue_len,
                    "network_id": status.network_id,
                    "environment": "simulation",
                    "secrets_exported": false,
                }),
            )
        }
        Err(_) => ("500 Internal Server Error", json!({"error": "NOT_READY"})),
    }
}

fn monetary_burns(node: &Mutex<LocalNode>) -> (&'static str, Value) {
    match node.lock() {
        Ok(guard) => match guard.native_assets() {
            Ok(assets) => ("200 OK", assets.skyrey_burns_public()),
            Err(_) => ("404 Not Found", json!({"error": "NOT_FOUND"})),
        },
        Err(_) => ("500 Internal Server Error", json!({"error": "NOT_READY"})),
    }
}

fn skyrey_testnet_emission_params() -> (&'static str, Value) {
    use sunrey_native_assets::{
        skyrey_testnet_v3_epoch_cap, SKYREY_CHALLENGE_WINDOW_BLOCKS_TESTNET,
        SKYREY_TESTNET_PARAMETER_SET_VERSION_V3, SKYREY_TESTNET_V3_CAP_FLOOR_MINOR,
        SKYREY_TESTNET_V3_CAP_INITIAL_MINOR, SKYREY_TESTNET_V3_DECAY_DEN,
        SKYREY_TESTNET_V3_DECAY_NUM, SKYREY_TESTNET_V3_DECAY_PERIOD_EPOCHS,
        SKYREY_TESTNET_V3_EMISSION_DELAY_BLOCKS, SKYREY_TESTNET_V3_EMIT_EPOCH_PAYLOAD_TAG,
        SKYREY_TESTNET_V3_EMIT_EPOCH_TX_VERSION, SKYREY_TESTNET_V3_FROZEN_CONTENT_SHA256,
        SKYREY_TESTNET_V3_PHI_MINOR_PPM, SKYREY_TESTNET_V3_SETTLEMENT_ANCHOR_TAG,
        SKYREY_TESTNET_V3_WISE_SPLIT_RULE_ID,
    };

    let mut schedule_preview: Vec<Value> = Vec::with_capacity(520);
    for epoch in 1..=520u64 {
        let cap = skyrey_testnet_v3_epoch_cap(epoch).unwrap_or(0);
        schedule_preview.push(json!([epoch, cap.to_string()]));
    }
    (
        "200 OK",
        json!({
            "parameter_set_version": SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
            "frozen": true,
            "frozen_content_sha256": SKYREY_TESTNET_V3_FROZEN_CONTENT_SHA256,
            "cap_initial_minor": SKYREY_TESTNET_V3_CAP_INITIAL_MINOR.to_string(),
            "cap_floor_minor": SKYREY_TESTNET_V3_CAP_FLOOR_MINOR.to_string(),
            "decay_num": SKYREY_TESTNET_V3_DECAY_NUM,
            "decay_den": SKYREY_TESTNET_V3_DECAY_DEN,
            "decay_period_epochs": SKYREY_TESTNET_V3_DECAY_PERIOD_EPOCHS,
            "phi_minor_ppm": SKYREY_TESTNET_V3_PHI_MINOR_PPM,
            "emission_delay_blocks": SKYREY_TESTNET_V3_EMISSION_DELAY_BLOCKS,
            "challenge_window_blocks": SKYREY_CHALLENGE_WINDOW_BLOCKS_TESTNET,
            "emit_epoch_tx_version": SKYREY_TESTNET_V3_EMIT_EPOCH_TX_VERSION,
            "emit_epoch_payload_tag": SKYREY_TESTNET_V3_EMIT_EPOCH_PAYLOAD_TAG,
            "settlement_anchor_tag": SKYREY_TESTNET_V3_SETTLEMENT_ANCHOR_TAG,
            "wise_split_rule_id": SKYREY_TESTNET_V3_WISE_SPLIT_RULE_ID,
            "cap_schedule_first_520_epochs": schedule_preview,
            "legal_review_state": "RESEARCH_REQUIRED",
        }),
    )
}

fn skyrey_epoch_cap(node: &Mutex<LocalNode>, query: &str) -> (&'static str, Value) {
    use sunrey_native_assets::{
        skyrey_testnet_v3_epoch_cap, SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
    };
    let epoch = query
        .split('&')
        .find_map(|pair| {
            let mut parts = pair.splitn(2, '=');
            let key = parts.next()?;
            if key == "epoch" {
                parts.next()?.parse::<u64>().ok()
            } else {
                None
            }
        })
        .or_else(|| {
            node.lock().ok().and_then(|guard| {
                guard
                    .native_assets()
                    .ok()
                    .map(|assets| assets.skyrey_last_emitted_epoch)
                    .filter(|e| *e > 0)
            })
        })
        .unwrap_or(1);
    let cap = skyrey_testnet_v3_epoch_cap(epoch).unwrap_or(0);
    (
        "200 OK",
        json!({
            "epoch": epoch,
            "cap_e_minor": cap.to_string(),
            "parameter_set_version": SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
            "legal_review_state": "RESEARCH_REQUIRED",
        }),
    )
}

fn skyrey_epoch_supply(node: &Mutex<LocalNode>) -> (&'static str, Value) {
    match node.lock() {
        Ok(guard) => match guard.native_assets() {
            Ok(assets) => {
                let epochs = assets.skyrey_epoch_supply_reports();
                (
                    "200 OK",
                    json!({
                        "asset_id": "SKYREY_COIN",
                        "epochs": epochs,
                        "legal_review_state": "RESEARCH_REQUIRED",
                    }),
                )
            }
            Err(_) => ("404 Not Found", json!({"error": "NOT_FOUND"})),
        },
        Err(_) => ("500 Internal Server Error", json!({"error": "NOT_READY"})),
    }
}

pub fn explorer_projection(node: &Mutex<LocalNode>) -> Value {
    match node.lock() {
        Ok(guard) => {
            let status = guard.status();
            json!({
                "blocks": {"height": status.height, "latest_block_id": status.latest_block_id},
                "network": {
                    "network_id": status.network_id,
                    "chain_id": status.chain_id,
                    "environment": status.environment,
                },
                "authoritative": false,
                "note": "explorer is a rebuildable projection",
            })
        }
        Err(_) => json!({"error": "NOT_READY"}),
    }
}
