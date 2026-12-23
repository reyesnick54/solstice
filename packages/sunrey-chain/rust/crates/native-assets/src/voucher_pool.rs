//! Per-epoch blind voucher reward pools (testnet EMIT_EPOCH v3 only).

use sha2::{Digest, Sha256};
use sunrey_protocol::domain_payload;

use crate::error::AssetError;
use crate::registry::NativeAssetId;
use crate::state::NativeAssetLedger;
use crate::skyrey_burn::SKYREY_PROTOCOL_SINK_ACCOUNT;
use crate::state::SkyReyBurnCategory;

pub const VOUCHER_POOL_ACCOUNT_PREFIX: &str = "skyrey.epoch.";
pub const VOUCHER_POOL_ACCOUNT_SUFFIX: &str = ".voucher_reward_pool";

pub const BLIND_VOUCHER_DISTRIBUTION_ROOT_DOMAIN: &str =
    "sunrey/skyrey/blind_voucher_distribution_root/v1";
pub const BLIND_VOUCHER_DISTRIBUTION_ROOT_LABEL: &str = "VOUCHER_POOL_V1";

/// Distribution root for settlement / EMIT_EPOCH v3 when payouts use the voucher pool (no pseudonym→address map).
pub fn blind_voucher_distribution_root_sentinel() -> [u8; 32] {
    let framed = domain_payload(
        BLIND_VOUCHER_DISTRIBUTION_ROOT_DOMAIN,
        BLIND_VOUCHER_DISTRIBUTION_ROOT_LABEL.as_bytes(),
    );
    Sha256::digest(&framed).into()
}

pub fn voucher_pool_account(epoch: u64) -> String {
    format!("{VOUCHER_POOL_ACCOUNT_PREFIX}{epoch}{VOUCHER_POOL_ACCOUNT_SUFFIX}")
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SkyReyEpochVoucherPool {
    pub epoch: u64,
    pub settlement_root_digest: [u8; 32],
    pub voucher_issuance_manifest_digest: [u8; 32],
    pub total_funded: u128,
    pub remaining: u128,
    pub expiry_height: u64,
    pub spent_serial_digests: std::collections::BTreeSet<[u8; 32]>,
}

impl NativeAssetLedger {
    pub fn skyrey_voucher_pool(&self, epoch: u64) -> Option<&SkyReyEpochVoucherPool> {
        self.skyrey_voucher_pools.get(&epoch)
    }

    pub fn fund_voucher_pool(
        &mut self,
        epoch: u64,
        settlement_root_digest: [u8; 32],
        voucher_issuance_manifest_digest: [u8; 32],
        quantity: u128,
        emission_height: u64,
        expiry_height: u64,
    ) -> Result<(), AssetError> {
        if quantity == 0 {
            return Err(AssetError::QuantityZero);
        }
        if self.skyrey_voucher_pools.contains_key(&epoch) {
            return Err(AssetError::StatefulInvalid);
        }
        let pool_account = voucher_pool_account(epoch);
        // Pool funds stay locked until redeemed; expiry burn runs in `expire_voucher_pool_remainder`.
        self.credit_challenge_hold(
            epoch,
            &pool_account,
            NativeAssetId::SkyReyCoin,
            quantity,
            emission_height,
            u64::MAX,
        )?;
        self.skyrey_voucher_pools.insert(
            epoch,
            SkyReyEpochVoucherPool {
                epoch,
                settlement_root_digest,
                voucher_issuance_manifest_digest,
                total_funded: quantity,
                remaining: quantity,
                expiry_height,
                spent_serial_digests: std::collections::BTreeSet::new(),
            },
        );
        Ok(())
    }

    pub fn redeem_from_voucher_pool(
        &mut self,
        epoch: u64,
        serial_digest: [u8; 32],
        denomination: u128,
        recipient: &str,
        height: u64,
    ) -> Result<(), AssetError> {
        let pool = self
            .skyrey_voucher_pools
            .get_mut(&epoch)
            .ok_or(AssetError::StatefulInvalid)?;
        if height >= pool.expiry_height {
            return Err(AssetError::AuthorizationExpired);
        }
        if denomination == 0 || denomination > pool.remaining {
            return Err(AssetError::StatelessInvalid);
        }
        if !pool.spent_serial_digests.insert(serial_digest) {
            return Err(AssetError::IssuanceReplay);
        }
        pool.remaining = pool.remaining.checked_sub(denomination).ok_or(AssetError::Overflow)?;
        let pool_account = voucher_pool_account(epoch);
        self.transfer_from_challenge_hold_to_available(
            epoch,
            &pool_account,
            recipient,
            NativeAssetId::SkyReyCoin,
            denomination,
            height,
        )
    }

    /// Burn unspent pool remainder after expiry via the protocol sink burn path.
    pub fn expire_voucher_pool_remainder(
        &mut self,
        epoch: u64,
        height: u64,
    ) -> Result<u128, AssetError> {
        let pool = self
            .skyrey_voucher_pools
            .get_mut(&epoch)
            .ok_or(AssetError::StatefulInvalid)?;
        if height < pool.expiry_height {
            return Err(AssetError::StatefulInvalid);
        }
        let burn_amount = pool.remaining;
        if burn_amount == 0 {
            return Ok(0);
        }
        pool.remaining = 0;
        let pool_account = voucher_pool_account(epoch);
        self.burn_locked_voucher_pool_remainder(epoch, &pool_account, burn_amount, height)?;
        self.record_skyrey_burn(SkyReyBurnCategory::ProtocolSink, burn_amount, epoch);
        Ok(burn_amount)
    }

    fn burn_locked_voucher_pool_remainder(
        &mut self,
        epoch: u64,
        pool_account: &str,
        amount: u128,
        height: u64,
    ) -> Result<(), AssetError> {
        let lock_id = Self::skyrey_challenge_lock_id(epoch, pool_account);
        let lock = self.locks.get(&lock_id).cloned().ok_or(AssetError::LockNotFound)?;
        if lock.status != crate::state::LockStatus::Locked {
            return Err(AssetError::StatefulInvalid);
        }
        if lock.quantity < amount {
            return Err(AssetError::SupplyInconsistency);
        }
        let asset = lock.asset_id;
        let mut holding = self.holding(pool_account, asset);
        holding.locked = holding.locked.checked_sub(amount).ok_or(AssetError::SupplyInconsistency)?;
        self.set_holding(holding);
        let mut supply = self.supply(asset);
        supply.locked = supply.locked.checked_sub(amount).ok_or(AssetError::SupplyInconsistency)?;
        supply.circulating = supply
            .circulating
            .checked_sub(amount)
            .ok_or(AssetError::SupplyInconsistency)?;
        self.supplies.insert(asset, supply);
        let mut sink = self.holding(SKYREY_PROTOCOL_SINK_ACCOUNT, asset);
        sink.available = sink.available.checked_add(amount).ok_or(AssetError::Overflow)?;
        self.set_holding(sink);
        let mut updated = lock;
        updated.quantity -= amount;
        if updated.quantity == 0 {
            updated.status = crate::state::LockStatus::Released;
        }
        self.locks.insert(lock_id, updated);
        let _ = height;
        self.refresh_skyrey_epoch_supply_snapshot();
        Ok(())
    }

    fn transfer_from_challenge_hold_to_available(
        &mut self,
        epoch: u64,
        pool_account: &str,
        recipient: &str,
        asset: NativeAssetId,
        quantity: u128,
        _height: u64,
    ) -> Result<(), AssetError> {
        let lock_id = Self::skyrey_challenge_lock_id(epoch, pool_account);
        let lock = self.locks.get(&lock_id).cloned().ok_or(AssetError::LockNotFound)?;
        if lock.status != crate::state::LockStatus::Locked || lock.quantity < quantity {
            return Err(AssetError::StatefulInvalid);
        }
        let mut pool_holding = self.holding(pool_account, asset);
        pool_holding.locked = pool_holding.locked.checked_sub(quantity).ok_or(AssetError::Overflow)?;
        self.set_holding(pool_holding);
        self.credit_available(recipient, asset, quantity)?;
        let mut supply = self.supply(asset);
        supply.locked = supply.locked.checked_sub(quantity).ok_or(AssetError::Overflow)?;
        supply.circulating = supply.circulating.checked_add(quantity).ok_or(AssetError::Overflow)?;
        self.supplies.insert(asset, supply);
        let mut updated = lock;
        updated.quantity -= quantity;
        self.locks.insert(lock_id, updated);
        Ok(())
    }

    pub fn release_expired_voucher_pools(&mut self, height: u64) -> Result<(), AssetError> {
        let epochs: Vec<u64> = self
            .skyrey_voucher_pools
            .iter()
            .filter(|(_, pool)| pool.remaining > 0 && height >= pool.expiry_height)
            .map(|(e, _)| *e)
            .collect();
        for epoch in epochs {
            self.expire_voucher_pool_remainder(epoch, height)?;
        }
        Ok(())
    }
}