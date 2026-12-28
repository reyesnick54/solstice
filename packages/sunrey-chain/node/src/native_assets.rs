//! Native asset execution on the development P2P node.

use ed25519_dalek::{Signature, Signer, SigningKey, Verifier, VerifyingKey};

use sunrey_native_assets::{
    apply_emit_epoch, apply_exchange_settlement, apply_native_asset,
    apply_skyrey_settlement_anchor, ApplyContext, AssetCrypto, AssetError, CryptoClass,
    CryptoPolicy, EmitEpochPayload, ExchangeSettlementAuthority, ExchangeSettlementPayload,
    IssuanceAuthorization, NativeAssetId, NativeAssetLedger, NativeAssetOp, NativeAssetPayload,
    SettlementApplyContext, SkyReySettlementAnchorPayload,
};

use crate::chain::{Genesis, Transaction, DEV_CHAIN_ID, DEV_NETWORK_ID};
use crate::crypto::{CRYPTO_SUITE_ID, SIG_ALG_ID};
use crate::error::{NodeError, NodeResult};
use crate::testnet::{address_of, require_address};
use crate::world_anchor::WorldAnchorPayload;

pub struct NodeAssetCrypto;

impl AssetCrypto for NodeAssetCrypto {
    fn suite_id(&self) -> &str {
        CRYPTO_SUITE_ID
    }

    fn algorithm_id(&self) -> &str {
        SIG_ALG_ID
    }

    fn crypto_class(&self) -> CryptoClass {
        CryptoClass::Classical
    }

    fn verify(
        &self,
        public_key: &[u8],
        message: &[u8],
        signature: &[u8],
    ) -> Result<(), AssetError> {
        let pk: [u8; 32] = public_key
            .try_into()
            .map_err(|_| AssetError::InvalidCryptoSuite)?;
        let sig: [u8; 64] = signature
            .try_into()
            .map_err(|_| AssetError::InvalidSignature)?;
        let verifying =
            VerifyingKey::from_bytes(&pk).map_err(|_| AssetError::InvalidCryptoSuite)?;
        verifying
            .verify(message, &Signature::from_bytes(&sig))
            .map_err(|_| AssetError::InvalidSignature)
    }
}

pub fn development_policy() -> CryptoPolicy {
    CryptoPolicy::development_classical(CRYPTO_SUITE_ID, SIG_ALG_ID)
}

pub fn sign_authorization(auth: &mut IssuanceAuthorization, seed: &[u8; 32]) {
    let key = SigningKey::from_bytes(seed);
    auth.suite_id = CRYPTO_SUITE_ID.to_string();
    auth.algorithm_id = SIG_ALG_ID.to_string();
    auth.public_key = key.verifying_key().to_bytes().to_vec();
    auth.signature = key.sign(&auth.unsigned_bytes()).to_bytes().to_vec();
}

pub fn sign_settlement_authority(auth: &mut ExchangeSettlementAuthority, seed: &[u8; 32]) {
    let key = SigningKey::from_bytes(seed);
    auth.suite_id = CRYPTO_SUITE_ID.to_string();
    auth.algorithm_id = SIG_ALG_ID.to_string();
    auth.public_key = key.verifying_key().to_bytes().to_vec();
    auth.signature = key.sign(&auth.unsigned_bytes()).to_bytes().to_vec();
}

fn environment_of(genesis: &Genesis) -> &'static str {
    if genesis.is_operated()
        || (genesis.network_id == DEV_NETWORK_ID && genesis.chain_id == DEV_CHAIN_ID)
    {
        "development"
    } else {
        "unknown"
    }
}

/// Who may do what on an operated network. Signatures are already verified;
/// this binds the verified key to the action.
pub fn enforce_authorities(tx: &Transaction, genesis: &Genesis) -> NodeResult<()> {
    let Some(authorities) = &genesis.authorities else {
        return Ok(());
    };
    let deny = |what: &str| Err(NodeError::Forbidden(what.into()));
    if tx.actor_id != address_of(&genesis.network_id, &tx.public_key)? {
        return deny("actor id is not the signer's address");
    }
    if WorldAnchorPayload::looks_like(&tx.payload) {
        return if tx.public_key == authorities.world_data {
            Ok(())
        } else {
            deny("world-data anchors need the data authority key")
        };
    }
    if EmitEpochPayload::looks_like(&tx.payload)
        || SkyReySettlementAnchorPayload::looks_like(&tx.payload)
    {
        return if tx.public_key == authorities.skyrey_settlement {
            Ok(())
        } else {
            deny("SkyRey settlement needs the settlement authority key")
        };
    }
    if !NativeAssetPayload::looks_like(&tx.payload) {
        return deny("payload type is not enabled on this network");
    }
    let (payload, rest) = NativeAssetPayload::decode_prefix(&tx.payload)
        .map_err(|e| NodeError::Validation(e.to_string()))?;
    if payload.op == NativeAssetOp::Issue {
        let authorization = IssuanceAuthorization::decode(rest)
            .map_err(|e| NodeError::Validation(e.to_string()))?;
        if tx.public_key != authorities.issuance || authorization.public_key != authorities.issuance
        {
            return deny("issuance needs the issuance authority key");
        }
        if payload.asset_id == NativeAssetId::SkyReyCoin {
            return deny("SkyRey Coin is issued by epoch emission only");
        }
        return require_address(&genesis.network_id, &payload.counterparty);
    }
    if payload.actor_id != tx.actor_id {
        return deny("only the holder can move or lock their own coins");
    }
    if payload.op == NativeAssetOp::Transfer {
        require_address(&genesis.network_id, &payload.counterparty)?;
    }
    Ok(())
}

/// The other account a transfer or issuance touches, for the activity index.
pub fn counterparty_of(tx: &Transaction) -> Option<String> {
    if !NativeAssetPayload::looks_like(&tx.payload) {
        return None;
    }
    let (payload, _) = NativeAssetPayload::decode_prefix(&tx.payload).ok()?;
    (!payload.counterparty.is_empty()).then_some(payload.counterparty)
}

pub fn apply_payload(
    ledger: &mut NativeAssetLedger,
    tx: &Transaction,
    height: u64,
    genesis: &Genesis,
) -> NodeResult<()> {
    if EmitEpochPayload::looks_like(&tx.payload) {
        let payload = EmitEpochPayload::decode(&tx.payload)
            .map_err(|e| NodeError::Validation(e.to_string()))?;
        let crypto = NodeAssetCrypto;
        let policy = development_policy();
        let environment = environment_of(genesis);
        let ctx = ApplyContext {
            height,
            network_id: &genesis.network_id,
            chain_id: &genesis.chain_id,
            environment,
            production_network_enabled: false,
            protocol_version: u32::from(genesis.protocol_version),
            crypto: &crypto,
            crypto_policy: &policy,
            authorization: None,
        };
        return apply_emit_epoch(ledger, &payload, &ctx)
            .map_err(|e| NodeError::Validation(e.to_string()));
    }
    if genesis.is_operated() && SkyReySettlementAnchorPayload::looks_like(&tx.payload) {
        let payload = SkyReySettlementAnchorPayload::decode(&tx.payload)
            .map_err(|e| NodeError::Validation(e.to_string()))?;
        let crypto = NodeAssetCrypto;
        let policy = development_policy();
        let ctx = ApplyContext {
            height,
            network_id: &genesis.network_id,
            chain_id: &genesis.chain_id,
            environment: environment_of(genesis),
            production_network_enabled: false,
            protocol_version: u32::from(genesis.protocol_version),
            crypto: &crypto,
            crypto_policy: &policy,
            authorization: None,
        };
        return apply_skyrey_settlement_anchor(ledger, &payload, &ctx, &[&tx.public_key])
            .map_err(|e| NodeError::Validation(e.to_string()));
    }
    if ExchangeSettlementPayload::looks_like(&tx.payload) {
        let payload = ExchangeSettlementPayload::decode(&tx.payload)
            .map_err(|e| NodeError::Validation(e.to_string()))?;
        let crypto = NodeAssetCrypto;
        let policy = development_policy();
        let settle_ctx = SettlementApplyContext {
            height,
            network_id: &genesis.network_id,
            chain_id: &genesis.chain_id,
            crypto: &crypto,
            crypto_policy: &policy,
        };
        return apply_exchange_settlement(ledger, &payload, &settle_ctx)
            .map_err(|e| NodeError::Validation(e.to_string()));
    }
    if !NativeAssetPayload::looks_like(&tx.payload) {
        return Ok(());
    }
    let (payload, rest) = NativeAssetPayload::decode_prefix(&tx.payload)
        .map_err(|e| NodeError::Validation(e.to_string()))?;
    let embedded = if rest.is_empty() {
        None
    } else {
        Some(
            IssuanceAuthorization::decode(rest)
                .map_err(|e| NodeError::Validation(e.to_string()))?,
        )
    };
    let crypto = NodeAssetCrypto;
    let policy = development_policy();
    let environment = environment_of(genesis);
    let ctx = ApplyContext {
        height,
        network_id: &genesis.network_id,
        chain_id: &genesis.chain_id,
        environment,
        production_network_enabled: false,
        protocol_version: u32::from(genesis.protocol_version),
        crypto: &crypto,
        crypto_policy: &policy,
        authorization: embedded.as_ref(),
    };
    apply_native_asset(ledger, &payload, &ctx).map_err(|e| NodeError::Validation(e.to_string()))
}

pub fn encode_with_auth(payload: &NativeAssetPayload, auth: &IssuanceAuthorization) -> Vec<u8> {
    let mut out = payload.encode();
    out.extend_from_slice(&auth.encode());
    out
}
