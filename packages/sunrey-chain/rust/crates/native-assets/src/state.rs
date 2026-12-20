use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use sunrey_protocol::{
    decode_string, decode_u128, decode_u32, decode_u64, encode_string, encode_u32, encode_u64,
};

use crate::authority::{ECONOMIC_UNIT_LABEL_DEVELOPMENT, ECONOMIC_UNIT_LABEL_TEST};
use crate::error::AssetError;
use crate::monetary::{supply_identity_class, AssetSupplyIdentityClass};
use crate::quantity::AssetQuantity;
use crate::registry::NativeAssetId;
use crate::registry::NativeAssetRegistry;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum LockStatus {
    Locked,
    Released,
    Expired,
}

impl LockStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Locked => "LOCKED",
            Self::Released => "RELEASED",
            Self::Expired => "EXPIRED",
        }
    }

    pub fn parse(value: &str) -> Result<Self, AssetError> {
        match value {
            "LOCKED" => Ok(Self::Locked),
            "RELEASED" => Ok(Self::Released),
            "EXPIRED" => Ok(Self::Expired),
            _ => Err(AssetError::SchemaInvalid),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum LockPurpose {
    ExchangeOrder,
    Escrow,
    Fee,
    ResourcePurchase,
    MachineCommerce,
    Settlement,
    ValidatorBond,
}

impl LockPurpose {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::ExchangeOrder => "EXCHANGE_ORDER",
            Self::Escrow => "ESCROW",
            Self::Fee => "FEE",
            Self::ResourcePurchase => "RESOURCE_PURCHASE",
            Self::MachineCommerce => "MACHINE_COMMERCE",
            Self::Settlement => "SETTLEMENT",
            Self::ValidatorBond => "VALIDATOR_BOND",
        }
    }

    pub fn parse(value: &str) -> Result<Self, AssetError> {
        match value {
            "EXCHANGE_ORDER" => Ok(Self::ExchangeOrder),
            "ESCROW" => Ok(Self::Escrow),
            "FEE" => Ok(Self::Fee),
            "RESOURCE_PURCHASE" => Ok(Self::ResourcePurchase),
            "MACHINE_COMMERCE" => Ok(Self::MachineCommerce),
            "SETTLEMENT" => Ok(Self::Settlement),
            "VALIDATOR_BOND" => Ok(Self::ValidatorBond),
            _ => Err(AssetError::SchemaInvalid),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AssetSupplyState {
    pub asset_id: NativeAssetId,
    pub issued: u128,
    pub burned: u128,
    pub circulating: u128,
    pub locked: u128,
    pub economic_unit_label: String,
}

impl AssetSupplyState {
    pub fn zero(asset_id: NativeAssetId) -> Self {
        Self {
            asset_id,
            issued: 0,
            burned: 0,
            circulating: 0,
            locked: 0,
            economic_unit_label: ECONOMIC_UNIT_LABEL_DEVELOPMENT.to_string(),
        }
    }

    pub fn reconcile(&self, registry: &NativeAssetRegistry) -> Result<(), AssetError> {
        let class = supply_identity_class(self.asset_id);
        if registry.get(self.asset_id).is_err() {
            return Err(AssetError::AssetUnknown);
        }
        let left = self.issued.checked_sub(self.burned).ok_or(AssetError::SupplyInconsistency)?;
        let right =
            self.circulating.checked_add(self.locked).ok_or(AssetError::SupplyInconsistency)?;
        if left != right {
            return Err(AssetError::SupplyInconsistency);
        }
        if class == AssetSupplyIdentityClass::EmissionOnly && self.issued < self.burned {
            return Err(AssetError::SupplyInconsistency);
        }
        Ok(())
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AssetHolding {
    pub actor_id: String,
    pub asset_id: NativeAssetId,
    pub available: u128,
    pub locked: u128,
}

impl AssetHolding {
    pub fn total(&self) -> Result<u128, AssetError> {
        self.available.checked_add(self.locked).ok_or(AssetError::Overflow)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AssetLock {
    pub lock_id: String,
    pub owner: String,
    pub asset_id: NativeAssetId,
    pub quantity: u128,
    pub purpose: LockPurpose,
    pub created_height: u64,
    pub expiration_height: Option<u64>,
    pub authorized_releaser: String,
    pub status: LockStatus,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AssetIssuanceRecord {
    pub record_id: String,
    pub authorization_id: String,
    pub asset_id: NativeAssetId,
    pub recipient: String,
    pub quantity: u128,
    pub height: u64,
    pub issuer: String,
    pub economic_unit_label: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SkyReyEpochIssuanceRecord {
    pub epoch: u64,
    pub emission_record_digest: [u8; 32],
    pub distribution_root: [u8; 32],
    pub total_quantity: u128,
    pub height: u64,
    pub parameter_set_version: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum SkyReyBurnCategory {
    HolderBurn,
    Reversal,
    ProtocolSink,
}

impl SkyReyBurnCategory {
    pub const ALL: &'static [Self] = &[Self::HolderBurn, Self::Reversal, Self::ProtocolSink];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::HolderBurn => "HOLDER_BURN",
            Self::Reversal => "REVERSAL",
            Self::ProtocolSink => "PROTOCOL_SINK",
        }
    }

    pub fn parse(value: &str) -> Result<Self, crate::error::AssetError> {
        match value {
            "HOLDER_BURN" => Ok(Self::HolderBurn),
            "REVERSAL" => Ok(Self::Reversal),
            "PROTOCOL_SINK" => Ok(Self::ProtocolSink),
            _ => Err(crate::error::AssetError::StatelessInvalid),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AssetBurnRecord {
    pub record_id: String,
    pub asset_id: NativeAssetId,
    pub holder: String,
    pub quantity: u128,
    pub height: u64,
    pub skyrey_burn_category: Option<SkyReyBurnCategory>,
    pub skyrey_emission_epoch: Option<u64>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct SkyReyEpochAggregate {
    pub emitted: u128,
    pub burned_holder: u128,
    pub burned_reversal: u128,
    pub burned_protocol_sink: u128,
    pub held: u128,
    pub released: u128,
    pub circulating: u128,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AssetTransferRecord {
    pub record_id: String,
    pub asset_id: NativeAssetId,
    pub sender: String,
    pub recipient: String,
    pub quantity: u128,
    pub height: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ExchangeSettlementRecord {
    pub settlement_id: String,
    pub trade_ids: Vec<String>,
    pub height: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NativeAssetLedger {
    pub registry: NativeAssetRegistry,
    pub supplies: BTreeMap<NativeAssetId, AssetSupplyState>,
    pub holdings: BTreeMap<(String, NativeAssetId), AssetHolding>,
    pub locks: BTreeMap<String, AssetLock>,
    pub issuances: BTreeMap<String, AssetIssuanceRecord>,
    pub burns: BTreeMap<String, AssetBurnRecord>,
    pub transfers: BTreeMap<String, AssetTransferRecord>,
    pub used_authorizations: BTreeMap<String, String>,
    pub exchange_authorities: BTreeMap<String, Vec<u8>>,
    pub used_settlements: BTreeMap<String, String>,
    pub used_settlement_nonces: BTreeMap<(String, u64), String>,
    pub settled_trades: BTreeMap<String, u128>,
    pub settlement_records: BTreeMap<String, ExchangeSettlementRecord>,
    pub skyrey_last_emitted_epoch: u64,
    pub skyrey_epoch_issuances: BTreeMap<u64, SkyReyEpochIssuanceRecord>,
    #[serde(skip)]
    pub skyrey_settlements: BTreeMap<u64, crate::skyrey_settlement::SkyReyAnchoredSettlement>,
    pub skyrey_epoch_aggregates: BTreeMap<u64, SkyReyEpochAggregate>,
}

impl Default for NativeAssetLedger {
    fn default() -> Self {
        Self::development()
    }
}

impl NativeAssetLedger {
    pub fn development() -> Self {
        Self::with_registry(NativeAssetRegistry::development())
    }

    pub fn with_skyrey() -> Self {
        Self::with_registry(NativeAssetRegistry::with_skyrey())
    }

    pub fn with_registry(registry: NativeAssetRegistry) -> Self {
        let mut supplies = BTreeMap::new();
        for id in registry.registered_asset_ids() {
            supplies.insert(id, AssetSupplyState::zero(id));
        }
        Self {
            registry,
            supplies,
            holdings: BTreeMap::new(),
            locks: BTreeMap::new(),
            issuances: BTreeMap::new(),
            burns: BTreeMap::new(),
            transfers: BTreeMap::new(),
            used_authorizations: BTreeMap::new(),
            exchange_authorities: BTreeMap::new(),
            used_settlements: BTreeMap::new(),
            used_settlement_nonces: BTreeMap::new(),
            settled_trades: BTreeMap::new(),
            settlement_records: BTreeMap::new(),
            skyrey_last_emitted_epoch: 0,
            skyrey_epoch_issuances: BTreeMap::new(),
            skyrey_settlements: BTreeMap::new(),
            skyrey_epoch_aggregates: BTreeMap::new(),
        }
    }

    pub fn for_network(network_id: &str) -> Self {
        if crate::emit_epoch::skyrey_network_allows_emission(network_id, false) {
            Self::with_skyrey()
        } else {
            Self::development()
        }
    }

    pub fn include_skyrey_canonical_extension(&self) -> bool {
        self.registry.skyrey_active_in_registry()
    }

    pub fn holding(&self, actor: &str, asset: NativeAssetId) -> AssetHolding {
        self.holdings.get(&(actor.to_string(), asset)).cloned().unwrap_or(AssetHolding {
            actor_id: actor.to_string(),
            asset_id: asset,
            available: 0,
            locked: 0,
        })
    }

    pub fn available(&self, actor: &str, asset: NativeAssetId) -> u128 {
        self.holding(actor, asset).available
    }

    pub fn set_holding(&mut self, holding: AssetHolding) {
        if holding.available == 0 && holding.locked == 0 {
            self.holdings.remove(&(holding.actor_id.clone(), holding.asset_id));
        } else {
            self.holdings.insert((holding.actor_id.clone(), holding.asset_id), holding);
        }
    }

    pub fn credit_available(
        &mut self,
        actor: &str,
        asset: NativeAssetId,
        amount: u128,
    ) -> Result<(), AssetError> {
        let mut holding = self.holding(actor, asset);
        holding.available = holding.available.checked_add(amount).ok_or(AssetError::Overflow)?;
        if holding.available > AssetQuantity::MAX {
            return Err(AssetError::Overflow);
        }
        self.set_holding(holding);
        Ok(())
    }

    pub fn debit_available(
        &mut self,
        actor: &str,
        asset: NativeAssetId,
        amount: u128,
    ) -> Result<(), AssetError> {
        let mut holding = self.holding(actor, asset);
        if holding.available < amount {
            if holding.locked > 0 && holding.available + holding.locked >= amount {
                return Err(AssetError::AssetLocked);
            }
            return Err(AssetError::InsufficientAsset);
        }
        holding.available -= amount;
        self.set_holding(holding);
        Ok(())
    }

    pub fn supply(&self, asset: NativeAssetId) -> AssetSupplyState {
        self.supplies.get(&asset).cloned().unwrap_or_else(|| AssetSupplyState::zero(asset))
    }

    pub fn reconcile_all(&self) -> Result<(), AssetError> {
        for asset in self.registry.registered_asset_ids() {
            let supply = self.supply(asset);
            supply.reconcile(&self.registry)?;
            let mut held_available = 0u128;
            let mut held_locked = 0u128;
            for holding in self.holdings.values() {
                if holding.asset_id == asset {
                    held_available = held_available
                        .checked_add(holding.available)
                        .ok_or(AssetError::Overflow)?;
                    held_locked =
                        held_locked.checked_add(holding.locked).ok_or(AssetError::Overflow)?;
                }
            }
            let mut lock_sum = 0u128;
            for lock in self.locks.values() {
                if lock.asset_id == asset && lock.status == LockStatus::Locked {
                    lock_sum = lock_sum.checked_add(lock.quantity).ok_or(AssetError::Overflow)?;
                }
            }
            if held_available != supply.circulating
                || held_locked != supply.locked
                || lock_sum != supply.locked
            {
                return Err(AssetError::SupplyInconsistency);
            }
        }
        for asset_id in self.supplies.keys() {
            if self.registry.get(*asset_id).is_err() {
                return Err(AssetError::SupplyInconsistency);
            }
        }
        Ok(())
    }

    #[cfg(test)]
    pub fn credit_emit_epoch_for_test(
        &mut self,
        recipient: &str,
        amount: u128,
    ) -> Result<(), AssetError> {
        use crate::registry::NativeAssetId;
        let asset = NativeAssetId::SkyReyCoin;
        self.registry.require_active(asset, 0)?;
        let mut supply = self.supply(asset);
        supply.issued = supply.issued.checked_add(amount).ok_or(AssetError::Overflow)?;
        supply.circulating = supply.circulating.checked_add(amount).ok_or(AssetError::Overflow)?;
        self.supplies.insert(asset, supply);
        self.credit_available(recipient, asset, amount)
    }

    pub fn canonical_bytes(&self) -> Vec<u8> {
        let mut out = Vec::new();
        out.extend_from_slice(&self.registry.encode());
        encode_u32(&mut out, self.supplies.len() as u32);
        for supply in self.supplies.values() {
            encode_string(&mut out, supply.asset_id.as_str());
            encode_u128_local(&mut out, supply.issued);
            encode_u128_local(&mut out, supply.burned);
            encode_u128_local(&mut out, supply.circulating);
            encode_u128_local(&mut out, supply.locked);
            encode_string(&mut out, &supply.economic_unit_label);
        }
        encode_u32(&mut out, self.holdings.len() as u32);
        for holding in self.holdings.values() {
            encode_string(&mut out, &holding.actor_id);
            encode_string(&mut out, holding.asset_id.as_str());
            encode_u128_local(&mut out, holding.available);
            encode_u128_local(&mut out, holding.locked);
        }
        encode_u32(&mut out, self.locks.len() as u32);
        for lock in self.locks.values() {
            encode_string(&mut out, &lock.lock_id);
            encode_string(&mut out, &lock.owner);
            encode_string(&mut out, lock.asset_id.as_str());
            encode_u128_local(&mut out, lock.quantity);
            encode_string(&mut out, lock.purpose.as_str());
            encode_u64(&mut out, lock.created_height);
            match lock.expiration_height {
                Some(h) => {
                    encode_u32(&mut out, 1);
                    encode_u64(&mut out, h);
                }
                None => encode_u32(&mut out, 0),
            }
            encode_string(&mut out, &lock.authorized_releaser);
            encode_string(&mut out, lock.status.as_str());
        }
        encode_u32(&mut out, self.used_authorizations.len() as u32);
        for (auth, record) in &self.used_authorizations {
            encode_string(&mut out, auth);
            encode_string(&mut out, record);
        }
        encode_u32(&mut out, self.issuances.len() as u32);
        for rec in self.issuances.values() {
            encode_string(&mut out, &rec.record_id);
            encode_string(&mut out, &rec.authorization_id);
            encode_string(&mut out, rec.asset_id.as_str());
            encode_string(&mut out, &rec.recipient);
            encode_u128_local(&mut out, rec.quantity);
            encode_u64(&mut out, rec.height);
            encode_string(&mut out, &rec.issuer);
            encode_string(&mut out, &rec.economic_unit_label);
        }
        encode_u32(&mut out, self.burns.len() as u32);
        for rec in self.burns.values() {
            encode_string(&mut out, &rec.record_id);
            encode_string(&mut out, rec.asset_id.as_str());
            encode_string(&mut out, &rec.holder);
            encode_u128_local(&mut out, rec.quantity);
            encode_u64(&mut out, rec.height);
            if self.include_skyrey_canonical_extension()
                && rec.asset_id == NativeAssetId::SkyReyCoin
            {
                encode_string(&mut out, rec.skyrey_burn_category.map(|c| c.as_str()).unwrap_or(""));
                encode_u64(&mut out, rec.skyrey_emission_epoch.unwrap_or(0));
            }
        }
        encode_u32(&mut out, self.transfers.len() as u32);
        for rec in self.transfers.values() {
            encode_string(&mut out, &rec.record_id);
            encode_string(&mut out, rec.asset_id.as_str());
            encode_string(&mut out, &rec.sender);
            encode_string(&mut out, &rec.recipient);
            encode_u128_local(&mut out, rec.quantity);
            encode_u64(&mut out, rec.height);
        }
        encode_u32(&mut out, self.exchange_authorities.len() as u32);
        for (issuer, key) in &self.exchange_authorities {
            encode_string(&mut out, issuer);
            sunrey_protocol::encode_bytes(&mut out, key);
        }
        encode_u32(&mut out, self.used_settlements.len() as u32);
        for (id, trades) in &self.used_settlements {
            encode_string(&mut out, id);
            encode_string(&mut out, trades);
        }
        encode_u32(&mut out, self.used_settlement_nonces.len() as u32);
        for ((issuer, nonce), settlement_id) in &self.used_settlement_nonces {
            encode_string(&mut out, issuer);
            encode_u64(&mut out, *nonce);
            encode_string(&mut out, settlement_id);
        }
        encode_u32(&mut out, self.settled_trades.len() as u32);
        for (trade_id, qty) in &self.settled_trades {
            encode_string(&mut out, trade_id);
            encode_u128_local(&mut out, *qty);
        }
        encode_u32(&mut out, self.settlement_records.len() as u32);
        for rec in self.settlement_records.values() {
            encode_string(&mut out, &rec.settlement_id);
            encode_u32(&mut out, rec.trade_ids.len() as u32);
            for trade_id in &rec.trade_ids {
                encode_string(&mut out, trade_id);
            }
            encode_u64(&mut out, rec.height);
        }
        if self.include_skyrey_canonical_extension() {
            encode_u64(&mut out, self.skyrey_last_emitted_epoch);
            encode_u32(&mut out, self.skyrey_epoch_issuances.len() as u32);
            for rec in self.skyrey_epoch_issuances.values() {
                encode_u64(&mut out, rec.epoch);
                sunrey_protocol::encode_bytes(&mut out, &rec.emission_record_digest);
                sunrey_protocol::encode_bytes(&mut out, &rec.distribution_root);
                encode_u128_local(&mut out, rec.total_quantity);
                encode_u64(&mut out, rec.height);
                encode_string(&mut out, &rec.parameter_set_version);
            }
            encode_u32(&mut out, self.skyrey_epoch_aggregates.len() as u32);
            for (epoch, aggregate) in &self.skyrey_epoch_aggregates {
                encode_u64(&mut out, *epoch);
                encode_u128_local(&mut out, aggregate.emitted);
                encode_u128_local(&mut out, aggregate.burned_holder);
                encode_u128_local(&mut out, aggregate.burned_reversal);
                encode_u128_local(&mut out, aggregate.burned_protocol_sink);
                encode_u128_local(&mut out, aggregate.held);
                encode_u128_local(&mut out, aggregate.released);
                encode_u128_local(&mut out, aggregate.circulating);
            }
            encode_u32(&mut out, self.skyrey_settlements.len() as u32);
            for rec in self.skyrey_settlements.values() {
                encode_skyrey_anchored_settlement(&mut out, rec);
            }
        }
        out
    }

    pub fn decode(bytes: &[u8]) -> Result<Self, AssetError> {
        use crate::registry::{decode_definition, NativeAssetRegistry, REGISTRY_SCHEMA_VERSION};
        let mut input = bytes;
        let schema_version = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)?;
        let asset_count = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
        let mut assets = BTreeMap::new();
        for _ in 0..asset_count {
            let def = decode_definition(&mut input)?;
            assets.insert(def.asset_id, def);
        }
        let registry = NativeAssetRegistry { schema_version, assets };
        if registry.schema_version != REGISTRY_SCHEMA_VERSION {
            return Err(AssetError::SchemaInvalid);
        }
        let supply_count = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
        let mut supplies = BTreeMap::new();
        for _ in 0..supply_count {
            let asset_id = NativeAssetId::parse(
                &decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?,
            )?;
            supplies.insert(
                asset_id,
                AssetSupplyState {
                    asset_id,
                    issued: decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?,
                    burned: decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?,
                    circulating: decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?,
                    locked: decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?,
                    economic_unit_label: decode_string(&mut input)
                        .map_err(|_| AssetError::DecodeFailed)?,
                },
            );
        }
        let holding_count = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
        let mut holdings = BTreeMap::new();
        for _ in 0..holding_count {
            let actor_id = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            let asset_id = NativeAssetId::parse(
                &decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?,
            )?;
            let holding = AssetHolding {
                actor_id: actor_id.clone(),
                asset_id,
                available: decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?,
                locked: decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?,
            };
            holdings.insert((actor_id, asset_id), holding);
        }
        let lock_count = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
        let mut locks = BTreeMap::new();
        for _ in 0..lock_count {
            let lock_id = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            let owner = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            let asset_id = NativeAssetId::parse(
                &decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?,
            )?;
            let quantity = decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            let purpose = crate::state::LockPurpose::parse(
                &decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?,
            )?;
            let created_height = decode_u64(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            let expiration_height = crate::state::decode_optional_u64(&mut input)?;
            let authorized_releaser =
                decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            let status = LockStatus::parse(
                &decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?,
            )?;
            locks.insert(
                lock_id.clone(),
                AssetLock {
                    lock_id,
                    owner,
                    asset_id,
                    quantity,
                    purpose,
                    created_height,
                    expiration_height,
                    authorized_releaser,
                    status,
                },
            );
        }
        let used_count = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
        let mut used_authorizations = BTreeMap::new();
        for _ in 0..used_count {
            let auth = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            let record = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            used_authorizations.insert(auth, record);
        }
        let iss_count = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
        let mut issuances = BTreeMap::new();
        for _ in 0..iss_count {
            let record_id = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            let rec = AssetIssuanceRecord {
                record_id: record_id.clone(),
                authorization_id: decode_string(&mut input)
                    .map_err(|_| AssetError::DecodeFailed)?,
                asset_id: NativeAssetId::parse(
                    &decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?,
                )?,
                recipient: decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?,
                quantity: decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?,
                height: decode_u64(&mut input).map_err(|_| AssetError::DecodeFailed)?,
                issuer: decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?,
                economic_unit_label: decode_string(&mut input)
                    .map_err(|_| AssetError::DecodeFailed)?,
            };
            issuances.insert(record_id, rec);
        }
        let burn_count = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
        let mut burns = BTreeMap::new();
        for _ in 0..burn_count {
            let record_id = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            let asset_id = NativeAssetId::parse(
                &decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?,
            )?;
            let holder = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            let quantity = decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            let height = decode_u64(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            let (skyrey_burn_category, skyrey_emission_epoch) =
                if registry.skyrey_active_in_registry() && asset_id == NativeAssetId::SkyReyCoin {
                    let category_raw =
                        decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                    let emission_epoch =
                        decode_u64(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                    let skyrey_burn_category = if category_raw.is_empty() {
                        None
                    } else {
                        Some(SkyReyBurnCategory::parse(&category_raw)?)
                    };
                    let skyrey_emission_epoch =
                        if emission_epoch == 0 { None } else { Some(emission_epoch) };
                    (skyrey_burn_category, skyrey_emission_epoch)
                } else {
                    (None, None)
                };
            let rec = AssetBurnRecord {
                record_id: record_id.clone(),
                asset_id,
                holder,
                quantity,
                height,
                skyrey_burn_category,
                skyrey_emission_epoch,
            };
            burns.insert(record_id, rec);
        }
        let xfer_count = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
        let mut transfers = BTreeMap::new();
        for _ in 0..xfer_count {
            let record_id = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            let rec = AssetTransferRecord {
                record_id: record_id.clone(),
                asset_id: NativeAssetId::parse(
                    &decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?,
                )?,
                sender: decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?,
                recipient: decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?,
                quantity: decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?,
                height: decode_u64(&mut input).map_err(|_| AssetError::DecodeFailed)?,
            };
            transfers.insert(record_id, rec);
        }
        let mut exchange_authorities = BTreeMap::new();
        let mut used_settlements = BTreeMap::new();
        let mut used_settlement_nonces = BTreeMap::new();
        let mut settled_trades = BTreeMap::new();
        let mut settlement_records = BTreeMap::new();
        if !input.is_empty() {
            let auth_count = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
            for _ in 0..auth_count {
                let issuer = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                let key = sunrey_protocol::decode_bytes(&mut input)
                    .map_err(|_| AssetError::DecodeFailed)?;
                exchange_authorities.insert(issuer, key);
            }
            let used_count = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
            for _ in 0..used_count {
                let id = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                let trades = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                used_settlements.insert(id, trades);
            }
            let nonce_count =
                decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
            for _ in 0..nonce_count {
                let issuer = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                let nonce = decode_u64(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                let settlement_id =
                    decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                used_settlement_nonces.insert((issuer, nonce), settlement_id);
            }
            let trade_count =
                decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
            for _ in 0..trade_count {
                let trade_id = decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                let qty = decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                settled_trades.insert(trade_id, qty);
            }
            let rec_count = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
            for _ in 0..rec_count {
                let settlement_id =
                    decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                let n = decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
                let mut trade_ids = Vec::with_capacity(n);
                for _ in 0..n {
                    trade_ids
                        .push(decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?);
                }
                let height = decode_u64(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                settlement_records.insert(
                    settlement_id.clone(),
                    ExchangeSettlementRecord { settlement_id, trade_ids, height },
                );
            }
        }
        let mut skyrey_last_emitted_epoch = 0u64;
        let mut skyrey_epoch_issuances = BTreeMap::new();
        let mut skyrey_settlements = BTreeMap::new();
        let mut skyrey_epoch_aggregates = BTreeMap::new();
        if registry.skyrey_active_in_registry() {
            if input.is_empty() {
                return Err(AssetError::SchemaInvalid);
            }
            skyrey_last_emitted_epoch =
                decode_u64(&mut input).map_err(|_| AssetError::DecodeFailed)?;
            let epoch_count =
                decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
            for _ in 0..epoch_count {
                let epoch = decode_u64(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                let emission_record_digest = sunrey_protocol::decode_bytes(&mut input)
                    .map_err(|_| AssetError::DecodeFailed)?;
                let distribution_root = sunrey_protocol::decode_bytes(&mut input)
                    .map_err(|_| AssetError::DecodeFailed)?;
                if emission_record_digest.len() != 32 || distribution_root.len() != 32 {
                    return Err(AssetError::SchemaInvalid);
                }
                let mut erd = [0u8; 32];
                let mut dr = [0u8; 32];
                erd.copy_from_slice(&emission_record_digest);
                dr.copy_from_slice(&distribution_root);
                let total_quantity =
                    decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                let height = decode_u64(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                let parameter_set_version =
                    decode_string(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                skyrey_epoch_issuances.insert(
                    epoch,
                    SkyReyEpochIssuanceRecord {
                        epoch,
                        emission_record_digest: erd,
                        distribution_root: dr,
                        total_quantity,
                        height,
                        parameter_set_version,
                    },
                );
            }
            if !input.is_empty() {
                let aggregate_count =
                    decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
                for _ in 0..aggregate_count {
                    let epoch = decode_u64(&mut input).map_err(|_| AssetError::DecodeFailed)?;
                    skyrey_epoch_aggregates.insert(
                        epoch,
                        SkyReyEpochAggregate {
                            emitted: decode_u128(&mut input)
                                .map_err(|_| AssetError::DecodeFailed)?,
                            burned_holder: decode_u128(&mut input)
                                .map_err(|_| AssetError::DecodeFailed)?,
                            burned_reversal: decode_u128(&mut input)
                                .map_err(|_| AssetError::DecodeFailed)?,
                            burned_protocol_sink: decode_u128(&mut input)
                                .map_err(|_| AssetError::DecodeFailed)?,
                            held: decode_u128(&mut input).map_err(|_| AssetError::DecodeFailed)?,
                            released: decode_u128(&mut input)
                                .map_err(|_| AssetError::DecodeFailed)?,
                            circulating: decode_u128(&mut input)
                                .map_err(|_| AssetError::DecodeFailed)?,
                        },
                    );
                }
            }
            if !input.is_empty() {
                let settlement_count =
                    decode_u32(&mut input).map_err(|_| AssetError::DecodeFailed)? as usize;
                for _ in 0..settlement_count {
                    let rec = decode_skyrey_anchored_settlement(&mut input)?;
                    skyrey_settlements.insert(rec.settlement_epoch, rec);
                }
            }
        }
        if !input.is_empty() {
            return Err(AssetError::SchemaInvalid);
        }
        Ok(Self {
            registry,
            supplies,
            holdings,
            locks,
            issuances,
            burns,
            transfers,
            used_authorizations,
            exchange_authorities,
            used_settlements,
            used_settlement_nonces,
            settled_trades,
            settlement_records,
            skyrey_last_emitted_epoch,
            skyrey_epoch_issuances,
            skyrey_settlements,
            skyrey_epoch_aggregates,
        })
    }

    pub fn holdings_for(&self, actor: &str) -> Vec<AssetHolding> {
        self.holdings.values().filter(|h| h.actor_id == actor).cloned().collect()
    }

    pub fn locks_for(&self, actor: &str) -> Vec<AssetLock> {
        self.locks.values().filter(|l| l.owner == actor).cloned().collect()
    }

    pub fn register_exchange_authority(
        &mut self,
        issuer: impl Into<String>,
        public_key: Vec<u8>,
    ) -> Result<(), AssetError> {
        let issuer = issuer.into();
        if issuer.is_empty() || public_key.is_empty() {
            return Err(AssetError::WrongAuthority);
        }
        if let Some(existing) = self.exchange_authorities.get(&issuer) {
            if existing != &public_key {
                return Err(AssetError::WrongAuthority);
            }
            return Ok(());
        }
        self.exchange_authorities.insert(issuer, public_key);
        Ok(())
    }

    pub fn require_exchange_authority(
        &mut self,
        issuer: &str,
        public_key: &[u8],
    ) -> Result<(), AssetError> {
        if let Some(existing) = self.exchange_authorities.get(issuer) {
            if existing != public_key {
                return Err(AssetError::WrongAuthority);
            }
            return Ok(());
        }
        self.register_exchange_authority(issuer, public_key.to_vec())
    }

    pub fn public_supply(&self, asset: NativeAssetId) -> serde_json::Value {
        let s = self.supply(asset);
        serde_json::json!({
            "asset_id": asset.as_str(),
            "ticker_status": "NOT_ASSIGNED",
            "issued": s.issued.to_string(),
            "burned": s.burned.to_string(),
            "circulating": s.circulating.to_string(),
            "locked": s.locked.to_string(),
            "economic_unit_label": s.economic_unit_label,
            "authority": "NATIVE_BLOCKCHAIN_AUTHORITY",
            "application_supply_imported": false,
        })
    }

    pub fn holdings_public_map(&self, actor: &str) -> serde_json::Map<String, serde_json::Value> {
        let mut out = serde_json::Map::new();
        for id in self.registry.registered_asset_ids() {
            let holding = self.holding(actor, id);
            out.insert(
                id.as_str().to_string(),
                serde_json::json!({
                    "available": holding.available.to_string(),
                    "locked": holding.locked.to_string(),
                }),
            );
        }
        out
    }

    pub fn reconciliation_public(&self) -> Result<serde_json::Value, AssetError> {
        self.reconcile_all()?;
        let mut supplies = serde_json::Map::new();
        for id in self.registry.registered_asset_ids() {
            supplies.insert(id.as_str().to_string(), self.public_supply(id));
        }
        Ok(serde_json::json!({
            "matched": true,
            "supplies": supplies,
            "authority": "NATIVE_BLOCKCHAIN_AUTHORITY",
        }))
    }
}

fn encode_u128_local(out: &mut Vec<u8>, value: u128) {
    sunrey_protocol::encode_u128(out, value);
}

fn encode_i128_local(out: &mut Vec<u8>, value: i128) {
    let bytes = value.to_be_bytes();
    sunrey_protocol::encode_bytes(out, &bytes);
}

fn decode_i128_local(input: &mut &[u8]) -> Result<i128, AssetError> {
    let bytes = sunrey_protocol::decode_bytes(input).map_err(|_| AssetError::DecodeFailed)?;
    if bytes.len() != 16 {
        return Err(AssetError::SchemaInvalid);
    }
    let mut arr = [0u8; 16];
    arr.copy_from_slice(&bytes);
    Ok(i128::from_be_bytes(arr))
}

fn encode_skyrey_anchored_settlement(
    out: &mut Vec<u8>,
    rec: &crate::skyrey_settlement::SkyReyAnchoredSettlement,
) {
    encode_u64(out, rec.settlement_epoch);
    sunrey_protocol::encode_bytes(out, &rec.settlement_root_digest);
    sunrey_protocol::encode_bytes(out, &rec.contributions_merkle_root);
    encode_i128_local(out, rec.w_q32);
    encode_u64(out, rec.anchor_height);
    encode_string(out, &rec.parameter_set_version);
    encode_u32(out, rec.contributions.len() as u32);
    for c in &rec.contributions {
        encode_string(out, &c.epoch_pseudonym);
        encode_u128_local(out, c.delta_r_minor);
    }
    encode_u32(out, rec.mappings.len() as u32);
    for m in &rec.mappings {
        encode_string(out, &m.epoch_pseudonym);
        encode_string(out, &m.testnet_address);
    }
}

fn decode_skyrey_anchored_settlement(
    input: &mut &[u8],
) -> Result<crate::skyrey_settlement::SkyReyAnchoredSettlement, AssetError> {
    let settlement_epoch = decode_u64(input).map_err(|_| AssetError::DecodeFailed)?;
    let settlement_root_digest = decode_digest32_local(input)?;
    let contributions_merkle_root = decode_digest32_local(input)?;
    let w_q32 = decode_i128_local(input)?;
    let anchor_height = decode_u64(input).map_err(|_| AssetError::DecodeFailed)?;
    let parameter_set_version = decode_string(input).map_err(|_| AssetError::DecodeFailed)?;
    let ccount = decode_u32(input).map_err(|_| AssetError::DecodeFailed)? as usize;
    let mut contributions = Vec::with_capacity(ccount);
    for _ in 0..ccount {
        let epoch_pseudonym = decode_string(input).map_err(|_| AssetError::DecodeFailed)?;
        let delta_r_minor = decode_u128(input).map_err(|_| AssetError::DecodeFailed)?;
        contributions.push(crate::skyrey_settlement::SettlementContribution {
            epoch_pseudonym,
            delta_r_minor,
        });
    }
    let mcount = decode_u32(input).map_err(|_| AssetError::DecodeFailed)? as usize;
    let mut mappings = Vec::with_capacity(mcount);
    for _ in 0..mcount {
        let epoch_pseudonym = decode_string(input).map_err(|_| AssetError::DecodeFailed)?;
        let testnet_address = decode_string(input).map_err(|_| AssetError::DecodeFailed)?;
        mappings.push(crate::skyrey_settlement::PseudonymAddressMapping {
            epoch_pseudonym,
            testnet_address,
        });
    }
    Ok(crate::skyrey_settlement::SkyReyAnchoredSettlement {
        settlement_epoch,
        settlement_root_digest,
        contributions_merkle_root,
        w_q32,
        contributions,
        mappings,
        parameter_set_version,
        anchor_height,
    })
}

fn decode_digest32_local(input: &mut &[u8]) -> Result<[u8; 32], AssetError> {
    let bytes = sunrey_protocol::decode_bytes(input).map_err(|_| AssetError::DecodeFailed)?;
    if bytes.len() != 32 {
        return Err(AssetError::SchemaInvalid);
    }
    let mut out = [0u8; 32];
    out.copy_from_slice(&bytes);
    Ok(out)
}

pub fn decode_optional_u64(input: &mut &[u8]) -> Result<Option<u64>, AssetError> {
    let flag = decode_u32(input).map_err(|_| AssetError::DecodeFailed)?;
    match flag {
        0 => Ok(None),
        1 => Ok(Some(decode_u64(input).map_err(|_| AssetError::DecodeFailed)?)),
        _ => Err(AssetError::SchemaInvalid),
    }
}

pub fn test_unit_label() -> &'static str {
    ECONOMIC_UNIT_LABEL_TEST
}
