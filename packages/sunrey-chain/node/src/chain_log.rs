//! Append-only certified chain log for operated networks.
//!
//! One file holds every finalized block together with the commit certificate
//! that finalized it. Each record is length-prefixed and checksummed, and is
//! synced before the block counts as applied. A torn final record (crash during
//! a write) is cut off on open; damage anywhere else refuses to open.

use std::fs::{File, OpenOptions};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::Path;

use crate::chain::Block;
use crate::consensus::CommitCertificate;
use crate::crypto::sha256;
use crate::error::{NodeError, NodeResult};

const RECORD_MAGIC: [u8; 4] = *b"SRL1";
const HEADER_BYTES: usize = 4 + 4 + 4 + 8;
const MAX_PART_BYTES: usize = 4 * 1_048_576;

fn store_err(err: impl std::fmt::Display) -> NodeError {
    NodeError::Store(err.to_string())
}

pub struct ChainLog {
    file: File,
    /// Byte offset of the record for height `index + 1`.
    offsets: Vec<u64>,
    end: u64,
}

impl std::fmt::Debug for ChainLog {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("ChainLog")
            .field("blocks", &self.offsets.len())
            .field("bytes", &self.end)
            .finish()
    }
}

enum Scan {
    Record(Box<(Block, CommitCertificate)>, u64),
    End,
    Torn,
}

impl ChainLog {
    pub fn open(dir: &Path) -> NodeResult<Self> {
        std::fs::create_dir_all(dir).map_err(store_err)?;
        let file = OpenOptions::new()
            .create(true)
            .truncate(false)
            .read(true)
            .write(true)
            .open(dir.join("chain.log"))
            .map_err(store_err)?;
        Ok(Self {
            file,
            offsets: Vec::new(),
            end: 0,
        })
    }

    /// Replay every record in order. Must run once, before `append`.
    pub fn replay(
        &mut self,
        mut apply: impl FnMut(Block, CommitCertificate) -> NodeResult<()>,
    ) -> NodeResult<()> {
        let len = self.file.metadata().map_err(store_err)?.len();
        let mut pos = 0u64;
        loop {
            match self.scan(pos, len)? {
                Scan::Record(record, next) => {
                    let (block, certificate) = *record;
                    let expected = self.offsets.len() as u64 + 1;
                    if block.header.height != expected {
                        return Err(NodeError::Store(format!(
                            "chain log height {} where {expected} was expected",
                            block.header.height
                        )));
                    }
                    apply(block, certificate)?;
                    self.offsets.push(pos);
                    pos = next;
                }
                Scan::End => break,
                Scan::Torn => {
                    self.file.set_len(pos).map_err(store_err)?;
                    self.file.sync_all().map_err(store_err)?;
                    break;
                }
            }
        }
        self.end = pos;
        Ok(())
    }

    fn scan(&mut self, pos: u64, len: u64) -> NodeResult<Scan> {
        if pos == len {
            return Ok(Scan::End);
        }
        if len - pos < HEADER_BYTES as u64 {
            return Ok(Scan::Torn);
        }
        let mut header = [0u8; HEADER_BYTES];
        self.file.seek(SeekFrom::Start(pos)).map_err(store_err)?;
        self.file.read_exact(&mut header).map_err(store_err)?;
        if header[0..4] != RECORD_MAGIC {
            return Err(NodeError::Store("chain log record header damaged".into()));
        }
        let block_len = u32::from_be_bytes(header[4..8].try_into().unwrap_or([0; 4])) as usize;
        let cert_len = u32::from_be_bytes(header[8..12].try_into().unwrap_or([0; 4])) as usize;
        if block_len > MAX_PART_BYTES || cert_len > MAX_PART_BYTES {
            return Err(NodeError::Store("chain log record length damaged".into()));
        }
        let next = pos + (HEADER_BYTES + block_len + cert_len) as u64;
        if next > len {
            return Ok(Scan::Torn);
        }
        let mut body = vec![0u8; block_len + cert_len];
        self.file.read_exact(&mut body).map_err(store_err)?;
        if sha256(&body)[..8] != header[12..20] {
            // Only the very last record can be a crash artefact.
            return if next == len {
                Ok(Scan::Torn)
            } else {
                Err(NodeError::Store("chain log checksum mismatch".into()))
            };
        }
        let block = Block::decode(&body[..block_len])?;
        let certificate = CommitCertificate::decode(&body[block_len..])?;
        Ok(Scan::Record(Box::new((block, certificate)), next))
    }

    pub fn append(&mut self, block: &Block, certificate: &CommitCertificate) -> NodeResult<()> {
        if block.header.height != self.offsets.len() as u64 + 1 {
            return Err(NodeError::Store("chain log append out of order".into()));
        }
        if certificate.block_id != block.block_id || certificate.height != block.header.height {
            return Err(NodeError::Store(
                "chain log certificate does not match its block".into(),
            ));
        }
        let mut body = block.encode()?;
        let block_len = body.len();
        body.extend_from_slice(&certificate.encode()?);
        let mut record = Vec::with_capacity(HEADER_BYTES + body.len());
        record.extend_from_slice(&RECORD_MAGIC);
        record.extend_from_slice(&(block_len as u32).to_be_bytes());
        record.extend_from_slice(&((body.len() - block_len) as u32).to_be_bytes());
        record.extend_from_slice(&sha256(&body)[..8]);
        record.extend_from_slice(&body);
        self.file
            .seek(SeekFrom::Start(self.end))
            .map_err(store_err)?;
        self.file.write_all(&record).map_err(store_err)?;
        self.file.sync_data().map_err(store_err)?;
        self.offsets.push(self.end);
        self.end += record.len() as u64;
        Ok(())
    }

    pub fn read(&mut self, height: u64) -> Option<(Block, CommitCertificate)> {
        let pos = *self
            .offsets
            .get(usize::try_from(height.checked_sub(1)?).ok()?)?;
        match self.scan(pos, self.end).ok()? {
            Scan::Record(record, _) => Some(*record),
            _ => None,
        }
    }

    pub fn len(&self) -> u64 {
        self.offsets.len() as u64
    }

    pub fn is_empty(&self) -> bool {
        self.offsets.is_empty()
    }

    pub fn bytes(&self) -> u64 {
        self.end
    }
}
