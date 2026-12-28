//! Read-only JSON views of chain state for explorers and dashboards.
//!
//! Everything here is read from the finalized chain. Quantities are decimal
//! strings in the coin's smallest unit; precision travels with them.

use serde_json::{json, Value};
use sunrey_native_assets::{
    EmitEpochPayload, NativeAssetId, NativeAssetPayload, SkyReySettlementAnchorPayload,
};

use crate::chain::{Block, DevChain, Transaction};
use crate::identity::unix_ms;
use crate::node::DevelopmentNode;
use crate::world_anchor::{WorldAnchorPayload, WorldAnchorRecord};

const MAX_PAGE: usize = 100;
const COINS: [NativeAssetId; 3] = [
    NativeAssetId::SunReyCoin,
    NativeAssetId::MoonReyCoin,
    NativeAssetId::SkyReyCoin,
];

type Response = (&'static str, String);

fn ok(value: Value) -> Response {
    ("200 OK", value.to_string())
}

fn not_found(what: &str) -> Response {
    ("404 Not Found", json!({ "error": what }).to_string())
}

struct Query<'a>(&'a str);

impl<'a> Query<'a> {
    fn get(&self, key: &str) -> Option<&'a str> {
        self.0
            .split('&')
            .filter_map(|pair| pair.split_once('='))
            .find(|(k, _)| *k == key)
            .map(|(_, v)| v)
    }

    fn number(&self, key: &str) -> Option<u64> {
        self.get(key)?.parse().ok()
    }

    fn limit(&self, default: usize) -> usize {
        self.number("limit")
            .and_then(|n| usize::try_from(n).ok())
            .unwrap_or(default)
            .clamp(1, MAX_PAGE)
    }

    fn hash(&self, key: &str) -> Option<[u8; 32]> {
        hex::decode(self.get(key)?).ok()?.try_into().ok()
    }
}

/// Handles `GET /v1/...`; anything else falls through to the operator routes.
pub fn route(node: &DevelopmentNode, line: &str) -> Option<Response> {
    let target = line.strip_prefix("GET ")?.split(' ').next()?;
    let (path, query) = target.split_once('?').unwrap_or((target, ""));
    let query = Query(query);
    Some(match path {
        "/v1/summary" => ok(summary(node)),
        "/v1/blocks" => blocks(node, &query),
        "/v1/block" => block(node, &query),
        "/v1/tx" => transaction(node, &query),
        "/v1/anchors" => anchors(node, &query),
        "/v1/anchor" => anchor(node, &query),
        "/v1/account" => account(node, &query),
        "/v1/validators" => ok(validators(node)),
        _ if path.starts_with("/v1/") => not_found("unknown route"),
        _ => return None,
    })
}

pub fn summary(node: &DevelopmentNode) -> Value {
    let halted = node.halted();
    let interval = node
        .config
        .consensus
        .as_ref()
        .map(|c| c.params.block_interval_ms)
        .unwrap_or(0);
    let mempool = node.mempool.lock().count();
    let chain = node.chain.lock();
    let tip = chain.tip();
    let tip_time = tip.map(|b| b.header.time_ms).unwrap_or(0);
    let age_ms = unix_ms().saturating_sub(tip_time);
    // Three missed blocks plus one full round of timeouts counts as stalled.
    let advancing = tip.is_some() && age_ms <= interval * 3 + 15_000;
    json!({
        "network_id": chain.genesis.network_id,
        "chain_id": chain.genesis.chain_id,
        "genesis_hash": hex::encode(chain.genesis.hash),
        "genesis_time_ms": chain.genesis.created_at_ms,
        "environment": "TESTNET",
        "monetary_value": false,
        "height": chain.height(),
        "tip_block_id": tip.map(|b| hex::encode(b.block_id)),
        "tip_time_ms": tip_time,
        "state_root": hex::encode(chain.state_root()),
        "block_interval_ms": interval,
        "advancing": advancing && halted.is_none(),
        "halted": halted,
        "transactions": chain.index.transactions,
        "pending_transactions": mempool,
        "accounts": chain.state.len(),
        "log_bytes": chain.log_bytes(),
        "coins": COINS.iter().map(|coin| coin_view(&chain, *coin)).collect::<Vec<_>>(),
    })
}

fn coin_view(chain: &DevChain, coin: NativeAssetId) -> Value {
    let Ok(definition) = chain.assets.registry.get(coin) else {
        return json!({ "asset_id": coin.as_str(), "registered": false });
    };
    let supply = chain.assets.supply(coin);
    let data = chain.anchors.totals(coin);
    json!({
        "asset_id": coin.as_str(),
        "registered": true,
        "display_name": definition.display_name,
        "precision": definition.precision,
        "status": definition.status.as_str(),
        "ticker_status": definition.ticker_status,
        "issuance_policy_id": definition.issuance_policy_id,
        "supply": {
            "issued": supply.issued.to_string(),
            "circulating": supply.circulating.to_string(),
            "locked": supply.locked.to_string(),
            "burned": supply.burned.to_string(),
        },
        "data": {
            "batches": data.batches,
            "observations": data.observations,
            "last_height": data.last_height,
        },
    })
}

fn validators(node: &DevelopmentNode) -> Value {
    let height = node.height();
    let signers: Vec<[u8; 32]> = node
        .chain
        .lock()
        .certified_block(height)
        .map(|(_, certificate)| {
            certificate
                .votes
                .iter()
                .map(|vote| vote.validator_id.0)
                .collect()
        })
        .unwrap_or_default();
    let set = node.validator_set_at_height(height).unwrap_or_default();
    json!({
        "height": height,
        "quorum_power": set.quorum_power(),
        "total_power": set.total_power(),
        "validators": set.validators.iter().map(|v| json!({
            "name": v.name,
            "validator_id": v.id.hex(),
            "consensus_public_key": hex::encode(v.consensus_public_key),
            "voting_power": v.voting_power,
            "signed_tip": signers.contains(&v.id.0),
        })).collect::<Vec<_>>(),
    })
}

fn block_row(block: &Block) -> Value {
    json!({
        "height": block.header.height,
        "block_id": hex::encode(block.block_id),
        "parent_id": hex::encode(block.header.parent_id),
        "state_root": hex::encode(block.header.state_root),
        "tx_root": hex::encode(block.header.tx_root),
        "time_ms": block.header.time_ms,
        "transactions": block.transactions.len(),
    })
}

fn blocks(node: &DevelopmentNode, query: &Query<'_>) -> Response {
    let chain = node.chain.lock();
    let top = query
        .number("before")
        .map(|before| before.saturating_sub(1))
        .unwrap_or(u64::MAX)
        .min(chain.height());
    let rows: Vec<Value> = (1..=top)
        .rev()
        .take(query.limit(20))
        .filter_map(|height| chain.block_by_height(height))
        .map(|block| block_row(&block))
        .collect();
    ok(json!({ "height": chain.height(), "blocks": rows }))
}

fn block(node: &DevelopmentNode, query: &Query<'_>) -> Response {
    let Some(height) = query.number("height") else {
        return not_found("height is required");
    };
    let record = node.chain.lock().certified_block(height);
    let Some((block, certificate)) = record else {
        return not_found("no finalized block at this height");
    };
    let mut view = block_row(&block);
    view["transactions"] = block
        .transactions
        .iter()
        .map(|tx| tx_view(tx, height, block.header.time_ms))
        .collect();
    view["certificate"] = json!({
        "round": certificate.round,
        "validator_set_hash": hex::encode(certificate.validator_set_hash),
        "votes": certificate.votes.iter().map(|vote| json!({
            "validator_id": vote.validator_id.hex(),
            "signature": hex::encode(vote.signature),
        })).collect::<Vec<_>>(),
    });
    ok(view)
}

fn transaction(node: &DevelopmentNode, query: &Query<'_>) -> Response {
    let Some(id) = query.hash("id") else {
        return not_found("id must be a transaction hash");
    };
    let chain = node.chain.lock();
    let found = chain
        .index
        .height_of(&id)
        .and_then(|height| chain.block_by_height(height))
        .and_then(|block| {
            block
                .transactions
                .iter()
                .find(|tx| tx.id() == id)
                .map(|tx| tx_view(tx, block.header.height, block.header.time_ms))
        });
    drop(chain);
    match found {
        Some(view) => ok(view),
        None if node.mempool.lock().contains(&id) => {
            ok(json!({ "tx_id": hex::encode(id), "status": "PENDING" }))
        }
        None => not_found("transaction not found"),
    }
}

fn tx_view(tx: &Transaction, height: u64, time_ms: u64) -> Value {
    let (kind, details) = describe(tx);
    json!({
        "tx_id": hex::encode(tx.id()),
        "status": "FINALIZED",
        "height": height,
        "time_ms": time_ms,
        "from": tx.actor_id,
        "nonce": tx.nonce,
        "kind": kind,
        "details": details,
    })
}

fn describe(tx: &Transaction) -> (&'static str, Value) {
    if let Ok(anchor) = WorldAnchorPayload::decode(&tx.payload) {
        return ("DATA_ANCHOR", anchor_payload_view(&anchor));
    }
    if let Ok((op, _)) = NativeAssetPayload::decode_prefix(&tx.payload) {
        return (
            "COIN",
            json!({
                "operation": op.op.as_str(),
                "asset_id": op.asset_id.as_str(),
                "quantity": op.quantity.to_string(),
                "to": op.counterparty,
            }),
        );
    }
    if let Ok(emission) = EmitEpochPayload::decode(&tx.payload) {
        return (
            "SKYREY_EMISSION",
            json!({
                "epoch": emission.epoch,
                "asset_id": emission.asset_id.as_str(),
                "quantity": emission.total_quantity.to_string(),
                "recipients": emission.distribution.len(),
            }),
        );
    }
    if let Ok(settlement) = SkyReySettlementAnchorPayload::decode(&tx.payload) {
        return (
            "SKYREY_SETTLEMENT",
            json!({
                "epoch": settlement.settlement_epoch,
                "settlement_id": settlement.settlement_id,
                "contributions": settlement.contributions.len(),
            }),
        );
    }
    ("OTHER", json!({ "payload_bytes": tx.payload.len() }))
}

fn anchor_payload_view(anchor: &WorldAnchorPayload) -> Value {
    json!({
        "coin_domain": anchor.coin_domain.as_str(),
        "source_id": anchor.source_id,
        "dataset_id": anchor.dataset_id,
        "license_id": anchor.license_id,
        "schema_id": anchor.schema_id,
        "merkle_root": hex::encode(anchor.merkle_root),
        "observations": anchor.leaf_count,
        "window_from_ms": anchor.window_from_ms,
        "window_to_ms": anchor.window_to_ms,
        "batch_id": anchor.batch_id().map(hex::encode).unwrap_or_default(),
        "coin_effect": "NONE",
    })
}

fn anchor_view(record: &WorldAnchorRecord) -> Value {
    let mut view = anchor_payload_view(&record.payload);
    view["height"] = json!(record.height);
    view["time_ms"] = json!(record.block_time_ms);
    view["tx_id"] = json!(hex::encode(record.tx_id));
    view["status"] = json!("FINALIZED");
    view
}

fn anchors(node: &DevelopmentNode, query: &Query<'_>) -> Response {
    let domain = match query.get("coin").map(NativeAssetId::parse) {
        None => None,
        Some(Ok(domain)) => Some(domain),
        Some(Err(_)) => return not_found("unknown coin"),
    };
    let skip = query
        .number("skip")
        .and_then(|n| usize::try_from(n).ok())
        .unwrap_or(0);
    let chain = node.chain.lock();
    let rows: Vec<Value> = chain
        .anchors
        .page(domain, skip, query.limit(20))
        .into_iter()
        .map(anchor_view)
        .collect();
    let total = match domain {
        Some(domain) => chain.anchors.totals(domain).batches,
        None => chain.anchors.len() as u64,
    };
    ok(json!({ "total": total, "anchors": rows }))
}

fn anchor(node: &DevelopmentNode, query: &Query<'_>) -> Response {
    let Some(batch) = query.hash("batch") else {
        return not_found("batch must be a batch id");
    };
    match node.chain.lock().anchors.get(&batch) {
        Some(record) => ok(anchor_view(record)),
        None => not_found("batch is not anchored"),
    }
}

fn account(node: &DevelopmentNode, query: &Query<'_>) -> Response {
    let Some(id) = query.get("id") else {
        return not_found("id is required");
    };
    let chain = node.chain.lock();
    let recent: Vec<Value> = chain
        .index
        .heights_for(id)
        .iter()
        .rev()
        .take(query.limit(10))
        .filter_map(|height| chain.block_by_height(*height))
        .flat_map(|block| {
            block
                .transactions
                .iter()
                .filter(|tx| {
                    tx.actor_id == id
                        || crate::native_assets::counterparty_of(tx).as_deref() == Some(id)
                })
                .map(|tx| tx_view(tx, block.header.height, block.header.time_ms))
                .collect::<Vec<_>>()
        })
        .collect();
    ok(json!({
        "account": id,
        "nonce": chain.state.get(id).map(|s| s.nonce).unwrap_or(0),
        "balances": chain.assets.holdings_public_map(id),
        "recent": recent,
    }))
}
