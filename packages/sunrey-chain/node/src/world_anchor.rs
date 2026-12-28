//! World-data anchors: one Merkle root per batch of open-data observations.
//!
//! An anchor proves that a batch of records existed, unchanged, at a height. It
//! never issues, burns, moves or prices a coin. The coin domain only says which
//! part of the economy the records describe (ADR-0060).

use std::collections::BTreeMap;

use sunrey_native_assets::NativeAssetId;

use crate::codec::{Reader, Writer};
use crate::crypto::sha256;
use crate::error::{NodeError, NodeResult};

pub const WORLD_ANCHOR_TAG: &str = "WorldDataAnchorV1";
pub const WORLD_BATCH_DOMAIN: &[u8] = b"SUNREY/WORLD/BATCH/v1\0";
pub const MAX_LEAVES_PER_ANCHOR: u32 = 100_000;
const MAX_LABEL_BYTES: usize = 160;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WorldAnchorPayload {
    pub coin_domain: NativeAssetId,
    pub source_id: String,
    pub dataset_id: String,
    pub license_id: String,
    pub schema_id: String,
    pub merkle_root: [u8; 32],
    pub leaf_count: u32,
    pub window_from_ms: u64,
    pub window_to_ms: u64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WorldAnchorRecord {
    pub batch_id: [u8; 32],
    pub payload: WorldAnchorPayload,
    pub height: u64,
    pub block_time_ms: u64,
    pub tx_id: [u8; 32],
}

fn label_ok(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= MAX_LABEL_BYTES
        && value.bytes().all(|b| (0x21..=0x7e).contains(&b))
}

impl WorldAnchorPayload {
    fn body(&self) -> NodeResult<Vec<u8>> {
        let mut w = Writer::new();
        w.string(self.coin_domain.as_str())?;
        w.string(&self.source_id)?;
        w.string(&self.dataset_id)?;
        w.string(&self.license_id)?;
        w.string(&self.schema_id)?;
        w.bytes32(&self.merkle_root);
        w.u32(self.leaf_count);
        w.u64(self.window_from_ms);
        w.u64(self.window_to_ms);
        Ok(w.finish())
    }

    /// The batch id is derived from the content, so it cannot be chosen.
    pub fn batch_id(&self) -> NodeResult<[u8; 32]> {
        let mut framed = WORLD_BATCH_DOMAIN.to_vec();
        framed.extend_from_slice(&self.body()?);
        Ok(sha256(&framed))
    }

    pub fn encode(&self) -> NodeResult<Vec<u8>> {
        let mut w = Writer::new();
        w.string(WORLD_ANCHOR_TAG)?;
        let mut out = w.finish();
        out.extend_from_slice(&self.body()?);
        Ok(out)
    }

    pub fn looks_like(bytes: &[u8]) -> bool {
        Reader::new(bytes)
            .string()
            .is_ok_and(|tag| tag == WORLD_ANCHOR_TAG)
    }

    pub fn decode(bytes: &[u8]) -> NodeResult<Self> {
        let mut r = Reader::new(bytes);
        if r.string()? != WORLD_ANCHOR_TAG {
            return Err(NodeError::Codec("not a world-data anchor".into()));
        }
        let payload = Self {
            coin_domain: NativeAssetId::parse(&r.string()?)
                .map_err(|e| NodeError::Codec(e.to_string()))?,
            source_id: r.string()?,
            dataset_id: r.string()?,
            license_id: r.string()?,
            schema_id: r.string()?,
            merkle_root: r.bytes32()?,
            leaf_count: r.u32()?,
            window_from_ms: r.u64()?,
            window_to_ms: r.u64()?,
        };
        r.finish()?;
        payload.validate()?;
        Ok(payload)
    }

    pub fn validate(&self) -> NodeResult<()> {
        let labels = [
            &self.source_id,
            &self.dataset_id,
            &self.license_id,
            &self.schema_id,
        ];
        if !labels.iter().all(|label| label_ok(label)) {
            return Err(NodeError::Validation("world anchor label invalid".into()));
        }
        if self.leaf_count == 0 || self.leaf_count > MAX_LEAVES_PER_ANCHOR {
            return Err(NodeError::Validation(
                "world anchor leaf count invalid".into(),
            ));
        }
        if self.merkle_root == [0u8; 32] {
            return Err(NodeError::Validation("world anchor root is empty".into()));
        }
        if self.window_from_ms > self.window_to_ms {
            return Err(NodeError::Validation("world anchor window invalid".into()));
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct DomainTotals {
    pub batches: u64,
    pub observations: u64,
    pub last_height: u64,
}

/// Rebuilt from finalized blocks; never a second source of truth.
#[derive(Debug, Clone, Default)]
pub struct WorldAnchorIndex {
    by_batch: BTreeMap<[u8; 32], usize>,
    records: Vec<WorldAnchorRecord>,
    totals: BTreeMap<NativeAssetId, DomainTotals>,
}

impl WorldAnchorIndex {
    pub fn contains(&self, batch_id: &[u8; 32]) -> bool {
        self.by_batch.contains_key(batch_id)
    }

    pub fn get(&self, batch_id: &[u8; 32]) -> Option<&WorldAnchorRecord> {
        self.by_batch.get(batch_id).map(|i| &self.records[*i])
    }

    pub fn insert(&mut self, record: WorldAnchorRecord) {
        let totals = self.totals.entry(record.payload.coin_domain).or_default();
        totals.batches += 1;
        totals.observations += u64::from(record.payload.leaf_count);
        totals.last_height = record.height;
        self.by_batch.insert(record.batch_id, self.records.len());
        self.records.push(record);
    }

    pub fn totals(&self, domain: NativeAssetId) -> DomainTotals {
        self.totals.get(&domain).cloned().unwrap_or_default()
    }

    pub fn len(&self) -> usize {
        self.records.len()
    }

    pub fn is_empty(&self) -> bool {
        self.records.is_empty()
    }

    /// Newest first. `skip` counts matching records.
    pub fn page(
        &self,
        domain: Option<NativeAssetId>,
        skip: usize,
        limit: usize,
    ) -> Vec<&WorldAnchorRecord> {
        self.records
            .iter()
            .rev()
            .filter(|r| domain.is_none_or(|d| r.payload.coin_domain == d))
            .skip(skip)
            .take(limit)
            .collect()
    }
}
