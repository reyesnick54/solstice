/**
 * Durable store for observations and their batches. Append-only: a revised
 * figure is a new row that names the one it replaces.
 *
 * The chain holds the proof, this holds the data. Losing this file loses data
 * but cannot change what was anchored.
 */

import { DatabaseSync } from 'node:sqlite';

import { buildMerkleTree, canonicalJson, contentDigest, leafHash, merkleProof, type ProofStep } from './canonical.ts';
import { OBSERVATION_SCHEMA, type CoinDomain, type Dataset, type Observation, type ParsedRecord } from './types.ts';

/** What the store needs to know about where records belong. */
type Origin = Pick<Dataset, 'coinDomain' | 'sourceId' | 'datasetId'>;

/** Bounds one proof tree and one anchor. */
export const MAX_BATCH = 5_000;

export type BatchRow = {
  readonly batchId: string | null;
  readonly localId: number;
  readonly coinDomain: CoinDomain;
  readonly sourceId: string;
  readonly datasetId: string;
  readonly merkleRoot: string;
  readonly leafCount: number;
  readonly windowFromMs: number;
  readonly windowToMs: number;
  readonly txId: string | null;
  readonly height: number | null;
};

export type ObservationView = {
  readonly id: string;
  readonly observation: Observation;
  readonly batchId: string | null;
  readonly anchored: boolean;
};

export type ObservationProof = {
  readonly id: string;
  /** The exact bytes that were hashed. */
  readonly canonical: string;
  readonly leafHash: string;
  readonly path: readonly ProofStep[];
  readonly merkleRoot: string;
  readonly batchId: string | null;
  readonly txId: string | null;
  readonly height: number | null;
};

export type DatasetStatus = {
  readonly datasetId: string;
  readonly sourceId: string;
  readonly lastAttemptMs: number | null;
  readonly lastSuccessMs: number | null;
  readonly lastError: string | null;
  readonly observations: number;
};

type Row = Record<string, string | number | null>;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS batch (
    local_id INTEGER PRIMARY KEY,
    batch_id TEXT UNIQUE, coin TEXT NOT NULL, source_id TEXT NOT NULL, dataset_id TEXT NOT NULL,
    merkle_root TEXT NOT NULL, leaf_count INTEGER NOT NULL,
    window_from INTEGER NOT NULL, window_to INTEGER NOT NULL,
    tx_id TEXT, height INTEGER
  ) STRICT;
  CREATE TABLE IF NOT EXISTS observation (
    seq INTEGER PRIMARY KEY,
    id TEXT NOT NULL UNIQUE, coin TEXT NOT NULL, source_id TEXT NOT NULL, dataset_id TEXT NOT NULL,
    record_id TEXT NOT NULL, subject_id TEXT NOT NULL, observed_at TEXT NOT NULL,
    digest TEXT NOT NULL, revision INTEGER NOT NULL, current INTEGER NOT NULL,
    canonical TEXT NOT NULL,
    batch INTEGER NOT NULL REFERENCES batch(local_id), leaf INTEGER NOT NULL
  ) STRICT;
  CREATE UNIQUE INDEX IF NOT EXISTS observation_current ON observation(dataset_id, record_id) WHERE current = 1;
  CREATE INDEX IF NOT EXISTS observation_coin ON observation(coin, seq);
  CREATE INDEX IF NOT EXISTS observation_dataset ON observation(dataset_id, seq);
  CREATE INDEX IF NOT EXISTS observation_subject ON observation(subject_id, seq);
  CREATE INDEX IF NOT EXISTS observation_latest ON observation(dataset_id, observed_at) WHERE current = 1;
  CREATE INDEX IF NOT EXISTS observation_batch ON observation(batch, leaf);
  CREATE TABLE IF NOT EXISTS dataset_status (
    dataset_id TEXT PRIMARY KEY, source_id TEXT NOT NULL,
    last_attempt INTEGER, last_success INTEGER, last_error TEXT,
    observations INTEGER NOT NULL DEFAULT 0
  ) STRICT;
`;

export class WorldDataStore {
  readonly #db: DatabaseSync;

  constructor(path: string) {
    this.#db = new DatabaseSync(path);
    this.#db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;');
    this.#db.exec(SCHEMA);
  }

  close(): void {
    this.#db.close();
  }

  /**
   * Keep what is new or changed, seal it into batches, and record both in one
   * transaction, so an observation never exists without its place in a batch.
   */
  ingest(dataset: Origin, licenseId: string, records: readonly ParsedRecord[], fetchedAtMs: number): readonly BatchRow[] {
    const fetchedAt = new Date(fetchedAtMs).toISOString();
    const current = this.#db.prepare(
      'SELECT seq, digest, revision FROM observation WHERE dataset_id = ? AND record_id = ? AND current = 1',
    );
    const fresh: { observation: Observation; digest: string; replaces: number | null }[] = [];
    const seen = new Set<string>();
    for (const record of records) {
      if (seen.has(record.recordId)) continue;
      seen.add(record.recordId);
      const previous = current.get(dataset.datasetId, record.recordId) as Row | undefined;
      const observation: Observation = {
        schema: OBSERVATION_SCHEMA,
        coinDomain: dataset.coinDomain,
        sourceId: dataset.sourceId,
        datasetId: dataset.datasetId,
        ...record,
        licenseId,
        fetchedAt,
        revision: previous === undefined ? 1 : Number(previous['revision']) + 1,
        supersedes: previous === undefined ? null : String(previous['digest']),
      };
      const digest = contentDigest(observation);
      if (previous !== undefined && previous['digest'] === digest) continue;
      fresh.push({ observation, digest, replaces: previous === undefined ? null : Number(previous['seq']) });
    }

    const sealed: BatchRow[] = [];
    if (fresh.length > 0) {
      this.#transaction(() => {
        for (let start = 0; start < fresh.length; start += MAX_BATCH) {
          sealed.push(this.#seal(dataset, fresh.slice(start, start + MAX_BATCH), fetchedAtMs));
        }
      });
    }
    this.#db
      .prepare(
        `INSERT INTO dataset_status (dataset_id, source_id, last_attempt, last_success, last_error, observations)
         VALUES (?, ?, ?, ?, NULL, ?)
         ON CONFLICT(dataset_id) DO UPDATE SET last_attempt = excluded.last_attempt, last_success = excluded.last_success,
           last_error = NULL, observations = observations + excluded.observations`,
      )
      .run(dataset.datasetId, dataset.sourceId, fetchedAtMs, fetchedAtMs, fresh.length);
    return sealed;
  }

  #seal(
    dataset: Origin,
    items: readonly { observation: Observation; digest: string; replaces: number | null }[],
    fetchedAtMs: number,
  ): BatchRow {
    const canonical = items.map((item) => canonicalJson(item.observation));
    const leaves = canonical.map(leafHash);
    const root = buildMerkleTree(leaves).root;
    const batch = this.#db
      .prepare(
        `INSERT INTO batch (coin, source_id, dataset_id, merkle_root, leaf_count, window_from, window_to)
         VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      )
      .get(dataset.coinDomain, dataset.sourceId, dataset.datasetId, root, items.length, fetchedAtMs, fetchedAtMs) as Row;
    const localId = Number(batch['local_id']);
    const retire = this.#db.prepare('UPDATE observation SET current = 0 WHERE seq = ?');
    const insert = this.#db.prepare(
      `INSERT INTO observation (id, coin, source_id, dataset_id, record_id, subject_id, observed_at, digest, revision, current, canonical, batch, leaf)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
    );
    items.forEach(({ observation, digest, replaces }, index) => {
      if (replaces !== null) retire.run(replaces);
      insert.run(
        leaves[index]!.toString('hex'),
        dataset.coinDomain,
        dataset.sourceId,
        dataset.datasetId,
        observation.recordId,
        observation.subject.id,
        observation.observedAt,
        digest,
        observation.revision,
        canonical[index]!,
        localId,
        index,
      );
    });
    return toBatch(batch);
  }

  #transaction(work: () => void): void {
    this.#db.exec('BEGIN IMMEDIATE');
    try {
      work();
      this.#db.exec('COMMIT');
    } catch (error) {
      this.#db.exec('ROLLBACK');
      throw error;
    }
  }

  recordFailure(dataset: Dataset, message: string, atMs: number): void {
    this.#db
      .prepare(
        `INSERT INTO dataset_status (dataset_id, source_id, last_attempt, last_error) VALUES (?, ?, ?, ?)
         ON CONFLICT(dataset_id) DO UPDATE SET last_attempt = excluded.last_attempt, last_error = excluded.last_error`,
      )
      .run(dataset.datasetId, dataset.sourceId, atMs, message.slice(0, 300));
  }

  /** Oldest first: anchors land in the order the data was collected. */
  nextUnanchored(): BatchRow | null {
    const row = this.#db.prepare('SELECT * FROM batch WHERE height IS NULL ORDER BY local_id LIMIT 1').get() as Row | undefined;
    return row === undefined ? null : toBatch(row);
  }

  markAnchored(localId: number, anchor: { readonly batchId: string; readonly txId: string; readonly height: number }): void {
    this.#db
      .prepare('UPDATE batch SET batch_id = ?, tx_id = ?, height = ? WHERE local_id = ? AND height IS NULL')
      .run(anchor.batchId, anchor.txId, anchor.height, localId);
  }

  observations(filter: {
    readonly coinDomain?: string | undefined;
    readonly datasetId?: string | undefined;
    readonly subjectId?: string | undefined;
    readonly before?: number | undefined;
    readonly limit: number;
  }): { readonly items: readonly ObservationView[]; readonly next: number | null } {
    const where: string[] = [];
    const args: (string | number)[] = [];
    const add = (clause: string, value: string | number | undefined): void => {
      if (value === undefined) return;
      where.push(clause);
      args.push(value);
    };
    add('o.coin = ?', filter.coinDomain);
    add('o.dataset_id = ?', filter.datasetId);
    add('o.subject_id = ?', filter.subjectId);
    add('o.seq < ?', filter.before);
    const rows = this.#db
      .prepare(
        `SELECT o.seq, o.id, o.canonical, b.batch_id, b.height FROM observation o JOIN batch b ON b.local_id = o.batch
         ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY o.seq DESC LIMIT ?`,
      )
      .all(...args, filter.limit) as Row[];
    return {
      items: rows.map(toView),
      next: rows.length === filter.limit ? Number(rows.at(-1)!['seq']) : null,
    };
  }

  /** The newest current record of each dataset: the world total where the publisher gives one. */
  latest(datasetIds: readonly string[]): readonly ObservationView[] {
    const world = new Map(
      (
        this.#db
          .prepare(
            `SELECT dataset_id, seq, max(observed_at) FROM observation INDEXED BY observation_subject
             WHERE subject_id = 'WLD' AND current = 1 GROUP BY dataset_id`,
          )
          .all() as Row[]
      ).map((row) => [String(row['dataset_id']), Number(row['seq'])]),
    );
    const newest = this.#db.prepare(
      'SELECT seq FROM observation WHERE dataset_id = ? AND current = 1 ORDER BY observed_at DESC LIMIT 1',
    );
    const view = this.#db.prepare(
      `SELECT o.id, o.canonical, b.batch_id, b.height FROM observation o JOIN batch b ON b.local_id = o.batch WHERE o.seq = ?`,
    );
    return datasetIds.flatMap((datasetId) => {
      const seq = world.get(datasetId) ?? (newest.get(datasetId) as Row | undefined)?.['seq'];
      return seq === undefined || seq === null ? [] : [toView(view.get(seq) as Row)];
    });
  }

  proof(id: string): ObservationProof | null {
    const row = this.#db
      .prepare(
        `SELECT o.canonical, o.leaf, o.batch, b.merkle_root, b.batch_id, b.tx_id, b.height
         FROM observation o JOIN batch b ON b.local_id = o.batch WHERE o.id = ?`,
      )
      .get(id) as Row | undefined;
    if (row === undefined) return null;
    const leaves = (this.#db.prepare('SELECT id FROM observation WHERE batch = ? ORDER BY leaf').all(row['batch']!) as Row[]).map(
      (leaf) => Buffer.from(String(leaf['id']), 'hex'),
    );
    return {
      id,
      canonical: String(row['canonical']),
      leafHash: id,
      path: merkleProof(buildMerkleTree(leaves), Number(row['leaf'])),
      merkleRoot: String(row['merkle_root']),
      batchId: row['batch_id'] === null ? null : String(row['batch_id']),
      txId: row['tx_id'] === null ? null : String(row['tx_id']),
      height: row['height'] === null ? null : Number(row['height']),
    };
  }

  statuses(): readonly DatasetStatus[] {
    return (this.#db.prepare('SELECT * FROM dataset_status').all() as Row[]).map((row) => ({
      datasetId: String(row['dataset_id']),
      sourceId: String(row['source_id']),
      lastAttemptMs: row['last_attempt'] as number | null,
      lastSuccessMs: row['last_success'] as number | null,
      lastError: row['last_error'] as string | null,
      observations: Number(row['observations']),
    }));
  }

  backlog(): { readonly batches: number; readonly observations: number } {
    const row = this.#db
      .prepare('SELECT count(*) AS batches, coalesce(sum(leaf_count), 0) AS observations FROM batch WHERE height IS NULL')
      .get() as Row;
    return { batches: Number(row['batches']), observations: Number(row['observations']) };
  }
}

function toView(row: Row): ObservationView {
  return {
    id: String(row['id']),
    observation: JSON.parse(String(row['canonical'])) as Observation,
    batchId: row['batch_id'] === null ? null : String(row['batch_id']),
    anchored: row['height'] !== null,
  };
}

function toBatch(row: Row): BatchRow {
  return Object.freeze({
    localId: Number(row['local_id']),
    batchId: row['batch_id'] as string | null,
    coinDomain: row['coin'] as CoinDomain,
    sourceId: String(row['source_id']),
    datasetId: String(row['dataset_id']),
    merkleRoot: String(row['merkle_root']),
    leafCount: Number(row['leaf_count']),
    windowFromMs: Number(row['window_from']),
    windowToMs: Number(row['window_to']),
    txId: row['tx_id'] as string | null,
    height: row['height'] as number | null,
  });
}
