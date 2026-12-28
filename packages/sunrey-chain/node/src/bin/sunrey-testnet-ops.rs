//! Operator tool for SunRey Testnet-2: build, sign and submit transactions.
//!
//! Reads the operator secret from `SUNREY_TESTNET_SECRET` and never prints it.
//! Test units have no monetary value.

use std::io::{Read, Write};
use std::net::TcpStream;
use std::time::{Duration, Instant};

use clap::{Parser, Subcommand};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sunrey_chain_node::chain::Transaction;
use sunrey_chain_node::native_assets::{encode_with_auth, sign_authorization};
use sunrey_chain_node::testnet::{
    address_of, OperatorSecret, Role, TESTNET_2_CHAIN_ID, TESTNET_2_NETWORK_ID,
};
use sunrey_chain_node::world_anchor::WorldAnchorPayload;
use sunrey_native_assets::skyrey_settlement::{
    aggregate_w_q32, settlement_distribution_root_digest,
};
use sunrey_native_assets::wise::{wise_emission_total, wise_split_for_parameter_set};
use sunrey_native_assets::{
    emit_epoch::wise_parameter_set, faucet_payload, AssetQuantity, DistributionEntry,
    EmitEpochPayload, FaucetRequest, IssuanceAuthorization, NativeAssetId, NativeAssetPayload,
    PseudonymAddressMapping, SettlementContribution, SkyReySettlementAnchorPayload,
    DEV_FAUCET_ISSUER, EMIT_EPOCH_TX_VERSION_V2, SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
};

type Failure = Box<dyn std::error::Error>;

#[derive(Parser)]
#[command(name = "sunrey-testnet-ops", about = "SunRey Testnet-2 operator tool")]
struct Cli {
    /// Operator API of any validator.
    #[arg(long, default_value = "127.0.0.1:28000", global = true)]
    node: String,
    /// Wait for the transaction to be finalized.
    #[arg(long, global = true)]
    wait: bool,
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    /// Print the public addresses of the operator roles.
    Addresses,
    /// Anchor a data batch described by JSON on stdin.
    Anchor {
        /// Print the batch id without submitting anything.
        #[arg(long)]
        describe: bool,
    },
    /// Issue SunRey Coin or MoonRey Coin test units.
    Issue {
        #[arg(long)]
        coin: String,
        /// Smallest units (6 decimals: 1000000 is one coin).
        #[arg(long)]
        units: u128,
        /// Defaults to the treasury address.
        #[arg(long)]
        to: Option<String>,
        /// Unique; a repeated id is refused by the chain.
        #[arg(long)]
        authorization: String,
    },
    /// Send test units from the treasury.
    Transfer {
        #[arg(long)]
        coin: String,
        #[arg(long)]
        units: u128,
        #[arg(long)]
        to: String,
    },
    /// Anchor a SkyRey civic settlement given as JSON on stdin, then emit it.
    SkyreyEpoch,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct AnchorInput {
    coin_domain: String,
    source_id: String,
    dataset_id: String,
    license_id: String,
    schema_id: String,
    merkle_root: String,
    leaf_count: u32,
    window_from_ms: u64,
    window_to_ms: u64,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct SettlementInput {
    epoch: u64,
    settlement_id: String,
    recorded_at_utc: String,
    contributions: Vec<ContributionInput>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ContributionInput {
    epoch_pseudonym: String,
    delta_r_minor: String,
    address: String,
}

fn main() {
    let cli = Cli::parse();
    match run(&cli) {
        Ok(value) => println!("{value}"),
        Err(err) => {
            eprintln!("{}", json!({ "error": err.to_string() }));
            std::process::exit(1);
        }
    }
}

fn run(cli: &Cli) -> Result<Value, Failure> {
    let secret = OperatorSecret::from_env()?;
    let address = |role| address_of(TESTNET_2_NETWORK_ID, &secret.wallet(role).public_key());
    match &cli.command {
        Command::Addresses => Ok(json!({
            "network_id": TESTNET_2_NETWORK_ID,
            "issuance": address(Role::Issuance)?,
            "world_data": address(Role::WorldData)?,
            "skyrey_settlement": address(Role::SkyreySettlement)?,
            "treasury": address(Role::Treasury)?,
        })),
        Command::Anchor { describe } => {
            let input: AnchorInput = stdin_json()?;
            let payload = WorldAnchorPayload {
                coin_domain: NativeAssetId::parse(&input.coin_domain)?,
                source_id: input.source_id,
                dataset_id: input.dataset_id,
                license_id: input.license_id,
                schema_id: input.schema_id,
                merkle_root: digest(&input.merkle_root)?,
                leaf_count: input.leaf_count,
                window_from_ms: input.window_from_ms,
                window_to_ms: input.window_to_ms,
            };
            payload.validate()?;
            if *describe {
                return Ok(json!({ "batch_id": hex::encode(payload.batch_id()?) }));
            }
            let mut out = submit(cli, &secret, Role::WorldData, payload.encode()?)?;
            out["batch_id"] = json!(hex::encode(payload.batch_id()?));
            Ok(out)
        }
        Command::Issue {
            coin,
            units,
            to,
            authorization,
        } => {
            let asset_id = NativeAssetId::parse(coin)?;
            let recipient = match to {
                Some(to) => to.clone(),
                None => address(Role::Treasury)?,
            };
            let payload = faucet_payload(&FaucetRequest {
                asset_id,
                recipient: recipient.clone(),
                quantity: *units,
                authorization_id: authorization.clone(),
            })?;
            let mut auth = IssuanceAuthorization {
                authorization_id: authorization.clone(),
                asset_id,
                recipient,
                quantity: *units,
                issuance_policy: payload.issuance_policy.clone(),
                proof_reference: payload.proof_reference.clone(),
                governance_policy_reference: "testnet-2.operator".into(),
                expiration_height: 0,
                issuer: DEV_FAUCET_ISSUER.into(),
                suite_id: String::new(),
                algorithm_id: String::new(),
                public_key: Vec::new(),
                signature: Vec::new(),
                network_id: TESTNET_2_NETWORK_ID.into(),
                chain_id: TESTNET_2_CHAIN_ID.into(),
            };
            sign_authorization(&mut auth, &secret.wallet_seed(Role::Issuance));
            submit(
                cli,
                &secret,
                Role::Issuance,
                encode_with_auth(&payload, &auth),
            )
        }
        Command::Transfer { coin, units, to } => {
            let quantity = AssetQuantity::new(NativeAssetId::parse(coin)?, *units)?;
            let payload = NativeAssetPayload::transfer(address(Role::Treasury)?, to, quantity);
            submit(cli, &secret, Role::Treasury, payload.encode())
        }
        Command::SkyreyEpoch => {
            let raw = stdin_text()?;
            let input: SettlementInput = serde_json::from_str(&raw)?;
            let record_digest: [u8; 32] = Sha256::digest(raw.as_bytes()).into();
            let (anchor, emission) = settlement(&input, record_digest)?;
            let anchored = submit(
                &Cli {
                    node: cli.node.clone(),
                    wait: true,
                    command: Command::Addresses,
                },
                &secret,
                Role::SkyreySettlement,
                anchor.encode(),
            )?;
            let emitted = submit(cli, &secret, Role::SkyreySettlement, emission.encode())?;
            Ok(json!({
                "epoch": input.epoch,
                "quantity": emission.total_quantity.to_string(),
                "settlement": anchored,
                "emission": emitted,
            }))
        }
    }
}

/// The amount is computed by the WISE rule from verified work; it cannot be
/// passed in, and the chain recomputes it before accepting.
fn settlement(
    input: &SettlementInput,
    record_digest: [u8; 32],
) -> Result<(SkyReySettlementAnchorPayload, EmitEpochPayload), Failure> {
    let version = SKYREY_TESTNET_PARAMETER_SET_VERSION_V3;
    let mut contributions = Vec::new();
    let mut mappings = Vec::new();
    for entry in &input.contributions {
        contributions.push(SettlementContribution {
            epoch_pseudonym: entry.epoch_pseudonym.clone(),
            delta_r_minor: entry.delta_r_minor.parse()?,
        });
        mappings.push(PseudonymAddressMapping {
            epoch_pseudonym: entry.epoch_pseudonym.clone(),
            testnet_address: entry.address.clone(),
        });
    }
    let anchor = SkyReySettlementAnchorPayload {
        settlement_epoch: input.epoch,
        settlement_id: input.settlement_id.clone(),
        recorded_at_utc: input.recorded_at_utc.clone(),
        emission_record_digest: record_digest,
        parameter_set_version: version.into(),
        contributions: contributions.clone(),
        mappings: mappings.clone(),
    };
    let params = wise_parameter_set(version, input.epoch)?;
    let total = wise_emission_total(aggregate_w_q32(&contributions)?, &params)?;
    let pairs: Vec<(String, u128)> = contributions
        .iter()
        .map(|c| (c.epoch_pseudonym.clone(), c.delta_r_minor))
        .collect();
    let shares: Vec<(String, u128)> = wise_split_for_parameter_set(version, &pairs, total)?
        .into_iter()
        .map(|share| (share.epoch_pseudonym, share.quantity))
        .collect();
    let mut merged = std::collections::BTreeMap::<String, u128>::new();
    for (pseudonym, quantity) in &shares {
        let address = mappings
            .iter()
            .find(|m| &m.epoch_pseudonym == pseudonym)
            .map(|m| m.testnet_address.clone())
            .ok_or("contribution has no address")?;
        *merged.entry(address).or_default() += quantity;
    }
    let anchored = anchor.verify_body(&params)?;
    let emission = EmitEpochPayload {
        version: EMIT_EPOCH_TX_VERSION_V2,
        asset_id: NativeAssetId::SkyReyCoin,
        epoch: input.epoch,
        settlement_root_digest: Some(anchored.settlement_root_digest),
        voucher_issuance_manifest_digest: None,
        emission_record_digest: record_digest,
        total_quantity: total,
        distribution_root: settlement_distribution_root_digest(&mappings, &shares)?,
        distribution: merged
            .into_iter()
            .map(|(recipient, quantity)| DistributionEntry {
                recipient,
                quantity,
            })
            .collect(),
        contributions,
        parameter_set_version: version.into(),
    };
    Ok((anchor, emission))
}

fn submit(
    cli: &Cli,
    secret: &OperatorSecret,
    role: Role,
    payload: Vec<u8>,
) -> Result<Value, Failure> {
    let wallet = secret.wallet(role);
    let actor = address_of(TESTNET_2_NETWORK_ID, &wallet.public_key())?;
    let account = get(&cli.node, &format!("/v1/account?id={actor}&limit=1"))?;
    let nonce = account["nonce"].as_u64().ok_or("node returned no nonce")? + 1;
    let tx = Transaction::sign(
        &wallet,
        TESTNET_2_NETWORK_ID,
        TESTNET_2_CHAIN_ID,
        &actor,
        nonce,
        payload,
        0,
    )?;
    let reply = http(&cli.node, "POST", "/tx", &hex::encode(tx.encode()?))?;
    let tx_id = reply["tx_id"]
        .as_str()
        .ok_or_else(|| format!("rejected: {}", reply["error"].as_str().unwrap_or("unknown")))?
        .to_string();
    if !cli.wait {
        return Ok(json!({ "tx_id": tx_id, "status": "PENDING" }));
    }
    let deadline = Instant::now() + Duration::from_secs(180);
    while Instant::now() < deadline {
        std::thread::sleep(Duration::from_millis(400));
        let found = get(&cli.node, &format!("/v1/tx?id={tx_id}"))?;
        if found["status"] == "FINALIZED" {
            return Ok(json!({
                "tx_id": tx_id,
                "status": "FINALIZED",
                "height": found["height"],
            }));
        }
    }
    Err(format!("{tx_id} was not finalized in time").into())
}

fn stdin_text() -> Result<String, Failure> {
    let mut raw = String::new();
    std::io::stdin().read_to_string(&mut raw)?;
    Ok(raw)
}

fn stdin_json<T: for<'de> Deserialize<'de>>() -> Result<T, Failure> {
    Ok(serde_json::from_str(&stdin_text()?)?)
}

fn digest(text: &str) -> Result<[u8; 32], Failure> {
    hex::decode(text)?
        .try_into()
        .map_err(|_| "digest must be 32 bytes".into())
}

fn get(node: &str, path: &str) -> Result<Value, Failure> {
    http(node, "GET", path, "")
}

fn http(node: &str, method: &str, path: &str, body: &str) -> Result<Value, Failure> {
    let mut stream = TcpStream::connect(node)?;
    stream.set_read_timeout(Some(Duration::from_secs(10)))?;
    write!(
        stream,
        "{method} {path} HTTP/1.1\r\nHost: {node}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    )?;
    let mut reply = String::new();
    stream.read_to_string(&mut reply)?;
    let (_, body) = reply.split_once("\r\n\r\n").ok_or("malformed reply")?;
    Ok(serde_json::from_str(body)?)
}
