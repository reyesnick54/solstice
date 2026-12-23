//! Protocol-native execution modules for the local development node.

mod civic_evidence_anchor;

pub use civic_evidence_anchor::{
    civic_evidence_schema_requires_registered_authority,
    tx_has_registered_civic_evidence_anchor_authority,
    TESTNET_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_KEY_ID,
};

use sunrey_crypto::{
    CryptoSuite, DevEd25519Sha256Suite, SigningSecret, DEV_ALGORITHM_ID, DEV_SUITE_ID,
};
use sunrey_native_assets::{
    apply_civic_settlement_reversal, apply_emit_epoch, apply_exchange_settlement,
    apply_native_asset, apply_skyrey_settlement_anchor, ApplyContext, AssetCrypto, AssetError,
    CivicSettlementApplyContext, CivicSettlementReversalPayload, CryptoClass, CryptoPolicy,
    EmitEpochPayload, ExchangeSettlementPayload, IssuanceAuthorization, NativeAssetLedger,
    NativeAssetPayload, SettlementApplyContext, SkyReySettlementAnchorPayload, LEDGER_STORE_KEY,
};
use sunrey_protocol::{
    decode_evidence_anchor_payload, decode_system_payload, hex_decode, RejectReason,
    SignedTransaction, TransactionFamily,
};
use sunrey_state::{ChainView, ObjectStore, NS_ASSET, NS_EVIDENCE, NS_OBJECT, NS_SYSTEM};

pub struct ExecutionContext<'a> {
    pub height: u64,
    pub network_id: &'a str,
    pub chain_id: &'a str,
    pub environment: &'a str,
    pub production_network_enabled: bool,
    pub authorization: Option<IssuanceAuthorization>,
}

struct SuiteCrypto {
    suite: DevEd25519Sha256Suite,
}

impl AssetCrypto for SuiteCrypto {
    fn suite_id(&self) -> &str {
        DEV_SUITE_ID
    }

    fn algorithm_id(&self) -> &str {
        DEV_ALGORITHM_ID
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
        self.suite.verify(public_key, message, signature).map_err(|_| AssetError::InvalidSignature)
    }
}

pub fn load_assets(view: &ChainView) -> Result<NativeAssetLedger, RejectReason> {
    let key = ObjectStore::namespaced(NS_ASSET, LEDGER_STORE_KEY);
    match view.store.get(&key) {
        Some(bytes) => NativeAssetLedger::decode(bytes).map_err(RejectReason::from),
        None => Ok(NativeAssetLedger::development()),
    }
}

pub fn store_assets(view: &mut ChainView, ledger: &NativeAssetLedger) {
    let key = ObjectStore::namespaced(NS_ASSET, LEDGER_STORE_KEY);
    view.store.put(key, ledger.canonical_bytes());
}

pub fn apply_transaction(
    view: &mut ChainView,
    tx: &SignedTransaction,
    ctx: &ExecutionContext<'_>,
) -> Result<(), RejectReason> {
    match tx.unsigned.family {
        TransactionFamily::System => apply_system(view, tx)?,
        TransactionFamily::EvidenceAnchor => apply_evidence_anchor(view, tx)?,
        TransactionFamily::NativeAsset => apply_native(view, tx, ctx)?,
        TransactionFamily::Identity => return Err(RejectReason::TransactionNotActivated),
        TransactionFamily::Oracle => apply_oracle_anchor(view, tx)?,
    }
    Ok(())
}

fn apply_native(
    view: &mut ChainView,
    tx: &SignedTransaction,
    ctx: &ExecutionContext<'_>,
) -> Result<(), RejectReason> {
    let mut ledger = load_assets(view)?;
    let crypto = SuiteCrypto { suite: DevEd25519Sha256Suite };
    let policy = CryptoPolicy::development_classical(DEV_SUITE_ID, DEV_ALGORITHM_ID);
    if ExchangeSettlementPayload::looks_like(&tx.unsigned.payload) {
        let payload =
            ExchangeSettlementPayload::decode(&tx.unsigned.payload).map_err(RejectReason::from)?;
        let settle_ctx = SettlementApplyContext {
            height: ctx.height,
            network_id: ctx.network_id,
            chain_id: ctx.chain_id,
            crypto: &crypto,
            crypto_policy: &policy,
        };
        apply_exchange_settlement(&mut ledger, &payload, &settle_ctx)
            .map_err(RejectReason::from)?;
        store_assets(view, &ledger);
        return Ok(());
    }
    if SkyReySettlementAnchorPayload::looks_like(&tx.unsigned.payload) {
        let payload = SkyReySettlementAnchorPayload::decode(&tx.unsigned.payload)
            .map_err(RejectReason::from)?;
        let apply_ctx = ApplyContext {
            height: ctx.height,
            network_id: ctx.network_id,
            chain_id: ctx.chain_id,
            environment: ctx.environment,
            production_network_enabled: ctx.production_network_enabled,
            protocol_version: 1,
            crypto: &crypto,
            crypto_policy: &policy,
            authorization: None,
        };
        let signers: Vec<&[u8]> =
            tx.auth.iter().map(|descriptor| descriptor.public_key.as_slice()).collect();
        apply_skyrey_settlement_anchor(&mut ledger, &payload, &apply_ctx, &signers)
            .map_err(RejectReason::from)?;
        store_assets(view, &ledger);
        return Ok(());
    }
    if CivicSettlementReversalPayload::looks_like(&tx.unsigned.payload) {
        let (payload, rest) =
            CivicSettlementReversalPayload::decode_with_trailer(&tx.unsigned.payload)
                .map_err(RejectReason::from)?;
        let authorization = if payload.is_v2() {
            if rest.is_empty() {
                return Err(RejectReason::UnauthorizedIssuance);
            }
            Some(IssuanceAuthorization::decode(rest).map_err(RejectReason::from)?)
        } else if rest.is_empty() {
            None
        } else {
            return Err(RejectReason::StatelessInvalid);
        };
        let civic_ctx = CivicSettlementApplyContext {
            height: ctx.height,
            network_id: ctx.network_id,
            chain_id: ctx.chain_id,
            production_network_enabled: ctx.production_network_enabled,
            crypto: &crypto,
            crypto_policy: &policy,
        };
        apply_civic_settlement_reversal(&mut ledger, &payload, authorization.as_ref(), &civic_ctx)
            .map_err(RejectReason::from)?;
        store_assets(view, &ledger);
        return Ok(());
    }
    if EmitEpochPayload::looks_like(&tx.unsigned.payload) {
        let payload = EmitEpochPayload::decode(&tx.unsigned.payload).map_err(RejectReason::from)?;
        let apply_ctx = ApplyContext {
            height: ctx.height,
            network_id: ctx.network_id,
            chain_id: ctx.chain_id,
            environment: ctx.environment,
            production_network_enabled: ctx.production_network_enabled,
            protocol_version: 1,
            crypto: &crypto,
            crypto_policy: &policy,
            authorization: None,
        };
        apply_emit_epoch(&mut ledger, &payload, &apply_ctx).map_err(RejectReason::from)?;
        store_assets(view, &ledger);
        return Ok(());
    }
    if sunrey_native_assets::RedeemVoucherPayload::looks_like(&tx.unsigned.payload) {
        let payload =
            sunrey_native_assets::RedeemVoucherPayload::decode(&tx.unsigned.payload)
                .map_err(RejectReason::from)?;
        let apply_ctx = ApplyContext {
            height: ctx.height,
            network_id: ctx.network_id,
            chain_id: ctx.chain_id,
            environment: ctx.environment,
            production_network_enabled: ctx.production_network_enabled,
            protocol_version: 1,
            crypto: &crypto,
            crypto_policy: &policy,
            authorization: None,
        };
        sunrey_native_assets::apply_redeem_voucher(&mut ledger, &payload, &apply_ctx)
            .map_err(RejectReason::from)?;
        store_assets(view, &ledger);
        return Ok(());
    }
    let (payload, rest) =
        NativeAssetPayload::decode_prefix(&tx.unsigned.payload).map_err(RejectReason::from)?;
    let (_fee_intent, rest) = sunrey_fees::split_fee_intent(rest)?;
    let embedded = if rest.is_empty() {
        None
    } else {
        Some(IssuanceAuthorization::decode(rest).map_err(RejectReason::from)?)
    };
    let authorization = embedded.as_ref().or(ctx.authorization.as_ref());
    let apply_ctx = ApplyContext {
        height: ctx.height,
        network_id: ctx.network_id,
        chain_id: ctx.chain_id,
        environment: ctx.environment,
        production_network_enabled: ctx.production_network_enabled,
        protocol_version: 1,
        crypto: &crypto,
        crypto_policy: &policy,
        authorization,
    };
    apply_native_asset(&mut ledger, &payload, &apply_ctx).map_err(RejectReason::from)?;
    store_assets(view, &ledger);
    Ok(())
}

fn apply_system(view: &mut ChainView, tx: &SignedTransaction) -> Result<(), RejectReason> {
    let payload = decode_system_payload(&tx.unsigned.payload)?;
    if payload.op != "SET_OBJECT" && payload.op != "NOTE" {
        return Err(RejectReason::InvalidStateTransition);
    }
    if payload.object_key.is_empty() || payload.object_key.len() > 256 {
        return Err(RejectReason::StatelessInvalid);
    }
    let prefix = if payload.op == "NOTE" { NS_SYSTEM } else { NS_OBJECT };
    let key = ObjectStore::namespaced(prefix, payload.object_key.as_bytes());
    view.store.put(key, payload.object_value);
    Ok(())
}

fn apply_oracle_anchor(view: &mut ChainView, tx: &SignedTransaction) -> Result<(), RejectReason> {
    if tx.unsigned.payload.is_empty() || tx.unsigned.payload.len() > 4096 {
        return Err(RejectReason::SizeExceeded);
    }
    let key = ObjectStore::namespaced(NS_OBJECT, b"oracle.observation");
    let mut value = Vec::new();
    value.extend_from_slice(&tx.unsigned.payload);
    view.store.put(key, value);
    Ok(())
}

fn apply_evidence_anchor(view: &mut ChainView, tx: &SignedTransaction) -> Result<(), RejectReason> {
    let payload = decode_evidence_anchor_payload(&tx.unsigned.payload)?;
    if payload.vault_record_hash.len() != 64 || hex_decode(&payload.vault_record_hash).is_err() {
        return Err(RejectReason::StatelessInvalid);
    }
    if payload.schema_id.is_empty() || payload.purpose.is_empty() {
        return Err(RejectReason::StatelessInvalid);
    }
    if civic_evidence_schema_requires_registered_authority(&payload.schema_id)
        && !tx_has_registered_civic_evidence_anchor_authority(view, &tx.auth)?
    {
        return Err(RejectReason::GovernanceRejected);
    }
    let key = ObjectStore::namespaced(NS_EVIDENCE, payload.vault_record_hash.as_bytes());
    if view.store.contains(&key) {
        return Err(RejectReason::StatefulInvalid);
    }
    let mut value = Vec::new();
    value.extend_from_slice(payload.schema_id.as_bytes());
    value.push(0);
    value.extend_from_slice(payload.purpose.as_bytes());
    view.store.put(key, value);
    Ok(())
}

pub fn encode_issue_bytes(
    payload: &sunrey_native_assets::NativeAssetPayload,
    mut authorization: IssuanceAuthorization,
    secret: &SigningSecret,
) -> Result<Vec<u8>, RejectReason> {
    let suite = DevEd25519Sha256Suite;
    authorization.suite_id = DEV_SUITE_ID.to_string();
    authorization.algorithm_id = DEV_ALGORITHM_ID.to_string();
    authorization.public_key = secret.public_key();
    authorization.signature =
        suite.sign(secret, &authorization.unsigned_bytes()).map_err(RejectReason::from)?;
    let mut out = payload.encode();
    out.extend_from_slice(&authorization.encode());
    Ok(out)
}

pub fn install_genesis_assets(view: &mut ChainView, genesis: &sunrey_protocol::GenesisV1) {
    for asset in &genesis.native_assets {
        let key = ObjectStore::namespaced(NS_ASSET, asset.asset_id.as_bytes());
        let mut value = Vec::new();
        value.extend_from_slice(asset.ticker_status.as_bytes());
        value.push(0);
        value.extend_from_slice(&asset.genesis_supply.to_be_bytes());
        value.push(u8::from(asset.implemented));
        view.store.put(key, value);
    }
    store_assets(view, &NativeAssetLedger::for_network(&genesis.network_id));
}

#[cfg(test)]
mod civic_evidence_anchor_tests {
    use super::*;
    use sunrey_protocol::{
        encode_evidence_anchor_payload, EvidenceAnchorPayload, SignedTransaction,
        UnsignedTransaction, SCHEMA_VERSION, SRCB_CODEC_ID,
    };
    use sunrey_state::ChainView;

    fn testnet_view() -> ChainView {
        let mut view = ChainView::default();
        store_assets(&mut view, &NativeAssetLedger::for_network("net_sunrey_testnet_1"));
        view
    }

    fn registered_civic_key() -> Vec<u8> {
        hex_decode(sunrey_native_assets::TESTNET_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_PUBLIC_KEY_HEX)
            .unwrap()
    }

    fn civic_anchor_tx(vault_hash: &str, key_id: &str, public_key: Vec<u8>) -> SignedTransaction {
        let payload = encode_evidence_anchor_payload(&EvidenceAnchorPayload {
            vault_record_hash: vault_hash.to_string(),
            schema_id: "sunrey.civic_integrity.evidence_batch.v1".to_string(),
            purpose: "cip.evidence.batch.anchor:civic.batch.skyrey-wave4-evidence-fixture-seed-v1"
                .to_string(),
        });
        SignedTransaction {
            unsigned: UnsignedTransaction {
                network_id: "net_sunrey_testnet_1".into(),
                chain_id: "chn_sunrey_testnet_1".into(),
                codec_id: SRCB_CODEC_ID.to_string(),
                schema_version: SCHEMA_VERSION,
                family: TransactionFamily::EvidenceAnchor,
                nonce: 0,
                idempotency_key: format!("civic-anchor-{vault_hash}"),
                payload,
            },
            auth: vec![sunrey_protocol::SignatureDescriptor {
                suite_id: DEV_SUITE_ID.to_string(),
                algorithm_id: DEV_ALGORITHM_ID.to_string(),
                key_id: key_id.to_string(),
                public_key,
                signature: vec![0u8; 64],
            }],
        }
    }

    #[test]
    fn anchors_civic_evidence_batch_via_evidence_anchor_family() {
        let mut view = testnet_view();
        let vault_hash = "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc";
        let tx = civic_anchor_tx(vault_hash, "any-label", registered_civic_key());
        apply_evidence_anchor(&mut view, &tx).expect("anchor applies");
        let key = ObjectStore::namespaced(NS_EVIDENCE, vault_hash.as_bytes());
        assert!(view.store.contains(&key));
    }

    #[test]
    fn civic_anchor_spoofed_key_id_rejected() {
        let mut view = testnet_view();
        let vault_hash = "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd";
        let tx = civic_anchor_tx(
            vault_hash,
            TESTNET_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_KEY_ID,
            vec![1u8; 32],
        );
        assert_eq!(apply_evidence_anchor(&mut view, &tx), Err(RejectReason::GovernanceRejected));
    }

    #[test]
    fn civic_anchor_rejected_on_network_without_registered_authority() {
        let mut view = ChainView::default();
        store_assets(&mut view, &NativeAssetLedger::development());
        let vault_hash = "eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee";
        let tx = civic_anchor_tx(vault_hash, "any-label", registered_civic_key());
        assert_eq!(apply_evidence_anchor(&mut view, &tx), Err(RejectReason::GovernanceRejected));
    }

    #[test]
    fn system_set_object_cannot_register_civic_authority() {
        let mut view = testnet_view();
        let attacker = vec![7u8; 32];
        let system = SignedTransaction {
            unsigned: UnsignedTransaction {
                network_id: "net_sunrey_testnet_1".into(),
                chain_id: "chn_sunrey_testnet_1".into(),
                codec_id: SRCB_CODEC_ID.to_string(),
                schema_version: SCHEMA_VERSION,
                family: TransactionFamily::System,
                nonce: 0,
                idempotency_key: "attacker-register".into(),
                payload: sunrey_protocol::encode_system_payload(&sunrey_protocol::SystemPayload {
                    op: "SET_OBJECT".into(),
                    object_key: "civic.evidence_anchor.authority.civic-testnet-evidence-anchor-v1"
                        .into(),
                    object_value: attacker.clone(),
                }),
            },
            auth: vec![],
        };
        let _ = apply_system(&mut view, &system);
        let vault_hash = "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff";
        let tx =
            civic_anchor_tx(vault_hash, TESTNET_CIVIC_EVIDENCE_ANCHOR_AUTHORITY_KEY_ID, attacker);
        assert_eq!(apply_evidence_anchor(&mut view, &tx), Err(RejectReason::GovernanceRejected));
    }
}
