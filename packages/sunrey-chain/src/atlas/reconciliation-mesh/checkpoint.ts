import type { UtcInstant } from '../../../../domain/src/time.ts';

import type { ReconciliationCheckpoint } from './types.ts';
import type { ReconciliationSourceSystem } from './taxonomy.ts';
import type { FinancialReconciliationRecord } from './types.ts';

export type CheckpointStore = {
  readonly save: (checkpoint: ReconciliationCheckpoint) => void;
  readonly get: (
    institutionId: string,
    sourceSystem: ReconciliationSourceSystem,
  ) => ReconciliationCheckpoint | null;
};

export class InMemoryCheckpointStore implements CheckpointStore {
  readonly #rows = new Map<string, ReconciliationCheckpoint>();

  private key(institutionId: string, sourceSystem: ReconciliationSourceSystem): string {
    return `${institutionId}::${sourceSystem}`;
  }

  save(checkpoint: ReconciliationCheckpoint): void {
    this.#rows.set(this.key(checkpoint.institutionId, checkpoint.sourceSystem), checkpoint);
  }

  get(institutionId: string, sourceSystem: ReconciliationSourceSystem): ReconciliationCheckpoint | null {
    return this.#rows.get(this.key(institutionId, sourceSystem)) ?? null;
  }
}

export function recordsAfterWatermark(
  records: readonly FinancialReconciliationRecord[],
  watermark: ReconciliationCheckpoint | null,
): readonly FinancialReconciliationRecord[] {
  if (!watermark) {
    return records;
  }
  const mark = Date.parse(watermark.watermarkObservedAt);
  return Object.freeze(
    records.filter((row) => {
      const observed = Date.parse(row.observedAt);
      if (observed > mark) {
        return true;
      }
      if (observed === mark && row.recordId > watermark.watermarkRecordId) {
        return true;
      }
      return false;
    }),
  );
}

export function checkpointFromRecords(
  institutionId: string,
  sourceSystem: ReconciliationSourceSystem,
  runId: string,
  records: readonly FinancialReconciliationRecord[],
  now: UtcInstant,
): ReconciliationCheckpoint | null {
  if (records.length === 0) {
    return null;
  }
  const latest = [...records].sort((a, b) => {
    const delta = Date.parse(a.observedAt) - Date.parse(b.observedAt);
    return delta !== 0 ? delta : a.recordId.localeCompare(b.recordId);
  }).at(-1)!;
  return Object.freeze({
    institutionId,
    sourceSystem,
    watermarkRecordId: latest.recordId,
    watermarkObservedAt: latest.observedAt,
    runId,
    updatedAt: now,
  });
}