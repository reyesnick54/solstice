/**
 * Collect → normalize → batch → anchor. Collection and anchoring are separate
 * loops: a slow publisher never delays an anchor, and a stalled chain never
 * loses data (batches wait in the store).
 */

import { parseExactJson } from './canonical.ts';
import { sourceOf } from './catalog.ts';
import type { BatchRow, WorldDataStore } from './store.ts';
import { OBSERVATION_SCHEMA, type Dataset } from './types.ts';

export type DataTransport = { getText(url: string): Promise<string> };

export type AnchorResult = { readonly batchId: string; readonly txId: string; readonly height: number };

export type AnchorPort = {
  /** Resolves once the anchor is finalized by the validators. */
  anchor(batch: BatchRow, schemaId: string): Promise<AnchorResult>;
};

export type PipelineLog = (event: string, fields: Readonly<Record<string, unknown>>) => void;

const RETRY_BASE_MS = 60_000;
const RETRY_MAX_MS = 6 * 60 * 60_000;

export class WorldDataPipeline {
  readonly #store: WorldDataStore;
  readonly #transport: DataTransport;
  readonly #chain: AnchorPort;
  readonly #datasets: readonly Dataset[];
  readonly #now: () => number;
  readonly #log: PipelineLog;
  readonly #failures = new Map<string, number>();
  readonly #nextDue = new Map<string, number>();

  constructor(input: {
    readonly store: WorldDataStore;
    readonly transport: DataTransport;
    readonly chain: AnchorPort;
    readonly datasets: readonly Dataset[];
    readonly now?: () => number;
    readonly log?: PipelineLog;
  }) {
    this.#store = input.store;
    this.#transport = input.transport;
    this.#chain = input.chain;
    this.#datasets = input.datasets;
    this.#now = input.now ?? Date.now;
    this.#log = input.log ?? (() => undefined);
    // A restart resumes the schedule instead of refetching everything.
    const statuses = new Map(this.#store.statuses().map((s) => [s.datasetId, s]));
    for (const dataset of this.#datasets) {
      const last = statuses.get(dataset.datasetId)?.lastSuccessMs;
      this.#nextDue.set(dataset.datasetId, last == null ? 0 : last + dataset.refreshMs);
    }
  }

  /** The dataset that has been due longest; frequent feeds win ties. */
  nextDue(): Dataset | null {
    const now = this.#now();
    const due = this.#datasets.filter((d) => this.#nextDue.get(d.datasetId)! <= now);
    due.sort(
      (a, b) => a.refreshMs - b.refreshMs || this.#nextDue.get(a.datasetId)! - this.#nextDue.get(b.datasetId)!,
    );
    return due[0] ?? null;
  }

  /** Returns false when nothing was due. */
  async collectOnce(): Promise<boolean> {
    const dataset = this.nextDue();
    if (dataset === null) return false;
    const started = this.#now();
    try {
      const text = await this.#transport.getText(dataset.url(started));
      const records = dataset.parse(dataset.format === 'text' ? text : parseExactJson(text), started);
      if (records.length === 0) throw new Error('publisher returned no usable records');
      const batches = this.#store.ingest(dataset, sourceOf(dataset).licenseId, records, this.#now());
      this.#failures.delete(dataset.datasetId);
      this.#nextDue.set(dataset.datasetId, this.#now() + dataset.refreshMs);
      this.#log('collected', {
        dataset: dataset.datasetId,
        records: records.length,
        fresh: batches.reduce((sum, b) => sum + b.leafCount, 0),
        ms: this.#now() - started,
      });
    } catch (error) {
      const count = (this.#failures.get(dataset.datasetId) ?? 0) + 1;
      this.#failures.set(dataset.datasetId, count);
      this.#nextDue.set(dataset.datasetId, this.#now() + Math.min(RETRY_BASE_MS * 2 ** (count - 1), RETRY_MAX_MS));
      const message = error instanceof Error ? error.message : String(error);
      this.#store.recordFailure(dataset, message, this.#now());
      this.#log('collect_failed', { dataset: dataset.datasetId, failures: count, error: message });
    }
    return true;
  }

  /** Returns false when every batch is anchored. */
  async anchorOnce(): Promise<boolean> {
    const batch = this.#store.nextUnanchored();
    if (batch === null) return false;
    const result = await this.#chain.anchor(batch, OBSERVATION_SCHEMA);
    this.#store.markAnchored(batch.localId, result);
    this.#log('anchored', {
      dataset: batch.datasetId,
      coin: batch.coinDomain,
      observations: batch.leafCount,
      height: result.height,
    });
    return true;
  }
}
