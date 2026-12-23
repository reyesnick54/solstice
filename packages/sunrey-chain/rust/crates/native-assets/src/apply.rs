use crate::authority::ECONOMIC_UNIT_LABEL_DEVELOPMENT;
use crate::crypto_policy::{AssetCrypto, CryptoPolicy};
use crate::emit_epoch::{
    self, skyrey_network_allows_emission, wise_parameter_set, EmitEpochPayload,
};
use crate::error::AssetError;
use crate::faucet::{require_faucet_environment, FAUCET_ACTOR};
use crate::issuance::{
    DevelopmentMoonReyIssuanceAuthority, DevelopmentSkyReyEmissionAuthority,
    DevelopmentSunReyIssuanceAuthority, EconomicAuthorizationArtifact, IssuanceAuthorization,
    IssuanceVerifyCtx, MoonReyIssuanceAuthorityPort, SkyReyEmissionAuthorityPort,
    SunReyNativeIssuanceAuthority, DEVELOPMENT_FAUCET_POLICY,
};
use crate::policy::AssetPolicy;
use crate::quantity::AssetQuantity;
use crate::registry::NativeAssetId;
use crate::skyrey_burn::validate_skyrey_burn;
use crate::skyrey_settlement::SkyReySettlementAnchorPayload;
use crate::state::SkyReyEpochIssuanceRecord;
use crate::state::{
    AssetBurnRecord, AssetIssuanceRecord, AssetLock, AssetTransferRecord, LockStatus,
    NativeAssetLedger,
};
use crate::transaction::{NativeAssetOp, NativeAssetPayload};

pub struct ApplyContext<'a> {
    pub height: u64,
    pub network_id: &'a str,
    pub chain_id: &'a str,
    pub environment: &'a str,
    pub production_network_enabled: bool,
    pub protocol_version: u32,
    pub crypto: &'a dyn AssetCrypto,
    pub crypto_policy: &'a CryptoPolicy,
    pub authorization: Option<&'a IssuanceAuthorization>,
}

pub fn apply_native_asset(
    ledger: &mut NativeAssetLedger,
    payload: &NativeAssetPayload,
    ctx: &ApplyContext<'_>,
) -> Result<(), AssetError> {
    AssetPolicy::operation_available(payload.op, ctx.protocol_version).require()?;
    ledger.registry.require_active(payload.asset_id, ctx.height)?;
    ledger.release_mature_challenge_holds(ctx.height)?;
    let result = match payload.op {
        NativeAssetOp::Transfer => apply_transfer(ledger, payload, ctx),
        NativeAssetOp::Issue => apply_issue(ledger, payload, ctx),
        NativeAssetOp::Burn => apply_burn(ledger, payload, ctx),
        NativeAssetOp::Lock => apply_lock(ledger, payload, ctx),
        NativeAssetOp::Unlock => apply_unlock(ledger, payload, ctx),
        NativeAssetOp::EmitEpoch | NativeAssetOp::RedeemVoucher => Err(AssetError::SchemaInvalid),
    };
    if result.is_ok() {
        ledger.reconcile_all()?;
    }
    result
}

fn apply_transfer(
    ledger: &mut NativeAssetLedger,
    payload: &NativeAssetPayload,
    ctx: &ApplyContext<'_>,
) -> Result<(), AssetError> {
    AssetPolicy::can_transfer(ledger, &payload.actor_id, payload, ctx.height).require()?;
    let qty = payload.quantity()?;
    ledger.debit_available(&payload.actor_id, qty.asset_id, qty.scaled_units)?;
    ledger.credit_available(&payload.counterparty, qty.asset_id, qty.scaled_units)?;
    let record_id = format!("xfr-{}-{}", ctx.height, payload.actor_id);
    ledger.transfers.insert(
        record_id.clone(),
        AssetTransferRecord {
            record_id,
            asset_id: qty.asset_id,
            sender: payload.actor_id.clone(),
            recipient: payload.counterparty.clone(),
            quantity: qty.scaled_units,
            height: ctx.height,
        },
    );
    Ok(())
}

pub fn apply_skyrey_settlement_anchor(
    ledger: &mut NativeAssetLedger,
    payload: &SkyReySettlementAnchorPayload,
    ctx: &ApplyContext<'_>,
    signer_public_keys: &[&[u8]],
) -> Result<(), AssetError> {
    if !skyrey_network_allows_emission(ctx.network_id, ctx.production_network_enabled) {
        return Err(AssetError::PolicyDenied);
    }
    if !ledger.registry.skyrey_active_in_registry() {
        return Err(AssetError::AssetInactive);
    }
    crate::skyrey_authorities::require_registered_settlement_signer(ledger, signer_public_keys)?;
    if ledger.skyrey_settlements.contains_key(&payload.settlement_epoch) {
        return Err(AssetError::SettlementReplay);
    }
    if !emit_epoch::is_testnet_wise_parameter_set(&payload.parameter_set_version) {
        return Err(AssetError::UnauthorizedIssuance);
    }
    let params = wise_parameter_set(&payload.parameter_set_version, payload.settlement_epoch)?;
    if params.blocks_per_epoch > 0 {
        let epoch_end = payload
            .settlement_epoch
            .checked_mul(params.blocks_per_epoch)
            .ok_or(AssetError::Overflow)?;
        if ctx.height < epoch_end {
            return Err(AssetError::StatefulInvalid);
        }
    }
    let mut anchored = payload.verify_body(&params)?;
    anchored.anchor_height = ctx.height;
    ledger.skyrey_settlements.insert(payload.settlement_epoch, anchored);
    ledger.reconcile_all()?;
    Ok(())
}

pub fn apply_emit_epoch(
    ledger: &mut NativeAssetLedger,
    payload: &EmitEpochPayload,
    ctx: &ApplyContext<'_>,
) -> Result<(), AssetError> {
    AssetPolicy::operation_available(NativeAssetOp::EmitEpoch, ctx.protocol_version).require()?;
    ledger.release_mature_challenge_holds(ctx.height)?;
    if payload.asset_id != NativeAssetId::SkyReyCoin {
        return Err(AssetError::WrongAsset);
    }
    ledger.registry.require_active(payload.asset_id, ctx.height)?;
    DevelopmentSkyReyEmissionAuthority.verify_epoch_emission(
        payload,
        ledger,
        ctx.network_id,
        ctx.production_network_enabled,
        ctx.height,
    )?;
    let qty = AssetQuantity::new(payload.asset_id, payload.total_quantity)?;
    let mut supply = ledger.supply(qty.asset_id);
    supply.issued = supply.issued.checked_add(qty.scaled_units).ok_or(AssetError::Overflow)?;
    if !payload.is_v2() && !payload.is_v3() {
        supply.circulating =
            supply.circulating.checked_add(qty.scaled_units).ok_or(AssetError::Overflow)?;
    }
    ledger.supplies.insert(qty.asset_id, supply);
    let release_height = if payload.is_v2() || payload.is_v3() {
        let challenge_window =
            emit_epoch::skyrey_challenge_window_for_parameter_set(&payload.parameter_set_version)?;
        ctx.height.checked_add(challenge_window).ok_or(AssetError::Overflow)?
    } else {
        ctx.height
    };
    if payload.is_v3() {
        let manifest = payload
            .voucher_issuance_manifest_digest
            .ok_or(AssetError::SchemaInvalid)?;
        let settlement_root = payload.settlement_root_digest.ok_or(AssetError::SchemaInvalid)?;
        ledger.fund_voucher_pool(
            payload.epoch,
            settlement_root,
            manifest,
            qty.scaled_units,
            ctx.height,
            release_height,
        )?;
    } else {
        for entry in &payload.distribution {
            if payload.is_v2() {
                ledger.credit_challenge_hold(
                    payload.epoch,
                    &entry.recipient,
                    qty.asset_id,
                    entry.quantity,
                    ctx.height,
                    release_height,
                )?;
            } else {
                ledger.credit_available(&entry.recipient, qty.asset_id, entry.quantity)?;
            }
        }
    }
    ledger.skyrey_last_emitted_epoch = payload.epoch;
    let record_id = format!("skyrey-epoch-{}", payload.epoch);
    ledger.issuances.insert(
        record_id.clone(),
        AssetIssuanceRecord {
            record_id: record_id.clone(),
            authorization_id: format!("emit-epoch-{}", payload.epoch),
            asset_id: qty.asset_id,
            recipient: format!("epoch:{}", payload.epoch),
            quantity: qty.scaled_units,
            height: ctx.height,
            issuer: "sunrey.skyrey.emission.authority".to_string(),
            economic_unit_label: ECONOMIC_UNIT_LABEL_DEVELOPMENT.to_string(),
        },
    );
    ledger.finalize_skyrey_epoch_emission(payload.epoch, qty.scaled_units);
    ledger.skyrey_epoch_issuances.insert(
        payload.epoch,
        SkyReyEpochIssuanceRecord {
            epoch: payload.epoch,
            emission_record_digest: payload.emission_record_digest,
            distribution_root: payload.distribution_root,
            total_quantity: payload.total_quantity,
            height: ctx.height,
            parameter_set_version: payload.parameter_set_version.clone(),
        },
    );
    ledger.reconcile_all()?;
    Ok(())
}

fn apply_issue(
    ledger: &mut NativeAssetLedger,
    payload: &NativeAssetPayload,
    ctx: &ApplyContext<'_>,
) -> Result<(), AssetError> {
    if payload.asset_id == NativeAssetId::SkyReyCoin {
        return Err(AssetError::UnauthorizedIssuance);
    }
    let auth = ctx.authorization.ok_or(AssetError::UnauthorizedIssuance)?;
    if auth.authorization_id != payload.authorization_id {
        return Err(AssetError::UnauthorizedIssuance);
    }
    if ledger.used_authorizations.contains_key(&auth.authorization_id) {
        return Err(AssetError::IssuanceReplay);
    }
    if auth.asset_id != payload.asset_id
        || auth.recipient != payload.counterparty
        || auth.quantity != payload.quantity
    {
        return Err(AssetError::UnauthorizedIssuance);
    }
    if payload.issuance_policy == DEVELOPMENT_FAUCET_POLICY || payload.actor_id == FAUCET_ACTOR {
        require_faucet_environment(
            ctx.environment,
            ctx.production_network_enabled,
            ctx.network_id,
        )?;
    }
    match payload.asset_id {
        NativeAssetId::SunReyCoin => {
            DevelopmentSunReyIssuanceAuthority.verify(
                auth,
                &IssuanceVerifyCtx {
                    crypto: ctx.crypto,
                    policy: ctx.crypto_policy,
                    height: ctx.height,
                    network_id: ctx.network_id,
                    chain_id: ctx.chain_id,
                },
            )?;
        }
        NativeAssetId::SkyReyCoin => return Err(AssetError::UnauthorizedIssuance),
        NativeAssetId::MoonReyCoin => {
            let artifact = EconomicAuthorizationArtifact {
                artifact_id: auth.authorization_id.clone(),
                schema_id: "sunrey.moonrey.economic_auth.dev.v1".to_string(),
                proof_reference: payload.proof_reference.clone(),
                labeled_test: payload.issuance_policy == DEVELOPMENT_FAUCET_POLICY
                    || payload.economic_unit_label == crate::authority::ECONOMIC_UNIT_LABEL_TEST
                    || payload.economic_unit_label == ECONOMIC_UNIT_LABEL_DEVELOPMENT,
            };
            DevelopmentMoonReyIssuanceAuthority.verify_economic_authorization(
                auth,
                &artifact,
                &IssuanceVerifyCtx {
                    crypto: ctx.crypto,
                    policy: ctx.crypto_policy,
                    height: ctx.height,
                    network_id: ctx.network_id,
                    chain_id: ctx.chain_id,
                },
            )?;
        }
    }
    AssetPolicy::can_issue(ledger, payload, ctx.height, true).require()?;
    let qty = AssetQuantity::new(payload.asset_id, payload.quantity)?;
    let mut supply = ledger.supply(qty.asset_id);
    supply.issued = supply.issued.checked_add(qty.scaled_units).ok_or(AssetError::Overflow)?;
    supply.circulating =
        supply.circulating.checked_add(qty.scaled_units).ok_or(AssetError::Overflow)?;
    if !payload.economic_unit_label.is_empty() {
        supply.economic_unit_label = payload.economic_unit_label.clone();
    }
    ledger.supplies.insert(qty.asset_id, supply);
    ledger.credit_available(&payload.counterparty, qty.asset_id, qty.scaled_units)?;
    let record_id = format!("iss-{}", auth.authorization_id);
    ledger.used_authorizations.insert(auth.authorization_id.clone(), record_id.clone());
    ledger.issuances.insert(
        record_id.clone(),
        AssetIssuanceRecord {
            record_id,
            authorization_id: auth.authorization_id.clone(),
            asset_id: qty.asset_id,
            recipient: payload.counterparty.clone(),
            quantity: qty.scaled_units,
            height: ctx.height,
            issuer: auth.issuer.clone(),
            economic_unit_label: if payload.economic_unit_label.is_empty() {
                ECONOMIC_UNIT_LABEL_DEVELOPMENT.to_string()
            } else {
                payload.economic_unit_label.clone()
            },
        },
    );
    Ok(())
}

fn apply_burn(
    ledger: &mut NativeAssetLedger,
    payload: &NativeAssetPayload,
    ctx: &ApplyContext<'_>,
) -> Result<(), AssetError> {
    AssetPolicy::can_burn(ledger, payload, ctx.height).require()?;
    let qty = payload.quantity()?;
    let (skyrey_burn_category, skyrey_emission_epoch) = if qty.asset_id == NativeAssetId::SkyReyCoin
    {
        let category =
            validate_skyrey_burn(ledger, payload, ctx.network_id, ctx.production_network_enabled)?;
        let epoch = ledger.skyrey_last_emitted_epoch;
        ledger.record_skyrey_burn(category, qty.scaled_units, epoch);
        (Some(category), if epoch == 0 { None } else { Some(epoch) })
    } else {
        (None, None)
    };
    ledger.debit_available(&payload.actor_id, qty.asset_id, qty.scaled_units)?;
    let mut supply = ledger.supply(qty.asset_id);
    supply.burned = supply.burned.checked_add(qty.scaled_units).ok_or(AssetError::Overflow)?;
    supply.circulating =
        supply.circulating.checked_sub(qty.scaled_units).ok_or(AssetError::SupplyInconsistency)?;
    ledger.supplies.insert(qty.asset_id, supply);
    let record_id = format!("brn-{}-{}", ctx.height, payload.actor_id);
    ledger.burns.insert(
        record_id.clone(),
        AssetBurnRecord {
            record_id,
            asset_id: qty.asset_id,
            holder: payload.actor_id.clone(),
            quantity: qty.scaled_units,
            height: ctx.height,
            skyrey_burn_category,
            skyrey_emission_epoch,
        },
    );
    Ok(())
}

fn apply_lock(
    ledger: &mut NativeAssetLedger,
    payload: &NativeAssetPayload,
    ctx: &ApplyContext<'_>,
) -> Result<(), AssetError> {
    AssetPolicy::can_lock(ledger, payload, ctx.height).require()?;
    if ledger.locks.contains_key(&payload.lock_id) {
        return Err(AssetError::StatefulInvalid);
    }
    let qty = payload.quantity()?;
    ledger.debit_available(&payload.actor_id, qty.asset_id, qty.scaled_units)?;
    let mut holding = ledger.holding(&payload.actor_id, qty.asset_id);
    holding.locked = holding.locked.checked_add(qty.scaled_units).ok_or(AssetError::Overflow)?;
    ledger.set_holding(holding);
    let mut supply = ledger.supply(qty.asset_id);
    supply.circulating =
        supply.circulating.checked_sub(qty.scaled_units).ok_or(AssetError::SupplyInconsistency)?;
    supply.locked = supply.locked.checked_add(qty.scaled_units).ok_or(AssetError::Overflow)?;
    ledger.supplies.insert(qty.asset_id, supply);
    let releaser = if payload.authorized_releaser.is_empty() {
        payload.actor_id.clone()
    } else {
        payload.authorized_releaser.clone()
    };
    ledger.refresh_skyrey_epoch_supply_snapshot();
    ledger.locks.insert(
        payload.lock_id.clone(),
        AssetLock {
            lock_id: payload.lock_id.clone(),
            owner: payload.actor_id.clone(),
            asset_id: qty.asset_id,
            quantity: qty.scaled_units,
            purpose: payload.lock_purpose.ok_or(AssetError::StatelessInvalid)?,
            created_height: ctx.height,
            expiration_height: payload.expiration_height,
            authorized_releaser: releaser,
            status: LockStatus::Locked,
        },
    );
    Ok(())
}

fn apply_unlock(
    ledger: &mut NativeAssetLedger,
    payload: &NativeAssetPayload,
    ctx: &ApplyContext<'_>,
) -> Result<(), AssetError> {
    let lock = ledger.locks.get(&payload.lock_id).cloned().ok_or(AssetError::LockNotFound)?;
    if lock.status != LockStatus::Locked {
        return Err(AssetError::StatefulInvalid);
    }
    if payload.actor_id != lock.authorized_releaser && payload.actor_id != lock.owner {
        return Err(AssetError::LockNotOwned);
    }
    if lock.asset_id != payload.asset_id {
        return Err(AssetError::CrossAssetArithmetic);
    }
    let mut holding = ledger.holding(&lock.owner, lock.asset_id);
    if holding.locked < lock.quantity {
        return Err(AssetError::SupplyInconsistency);
    }
    holding.locked -= lock.quantity;
    holding.available = holding.available.checked_add(lock.quantity).ok_or(AssetError::Overflow)?;
    ledger.set_holding(holding);
    let mut supply = ledger.supply(lock.asset_id);
    supply.locked =
        supply.locked.checked_sub(lock.quantity).ok_or(AssetError::SupplyInconsistency)?;
    supply.circulating =
        supply.circulating.checked_add(lock.quantity).ok_or(AssetError::Overflow)?;
    ledger.supplies.insert(lock.asset_id, supply);
    let mut updated = lock;
    if updated.expiration_height.is_some_and(|exp| ctx.height > exp) {
        updated.status = LockStatus::Expired;
    } else {
        updated.status = LockStatus::Released;
    }
    ledger.locks.insert(updated.lock_id.clone(), updated);
    ledger.refresh_skyrey_epoch_supply_snapshot();
    Ok(())
}
