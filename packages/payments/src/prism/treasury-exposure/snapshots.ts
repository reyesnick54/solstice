import { createHash, randomUUID } from 'node:crypto';

import type { UtcInstant } from '../../../../domain/src/time.ts';
import type { TreasuryExposureSnapshot, TreasuryRiskDashboard } from './types.ts';

function stableDigest(dashboard: TreasuryRiskDashboard): string {
  const payload = JSON.stringify(dashboard, (_key, value) =>
    typeof value === 'bigint' ? value.toString() : value,
  );
  return createHash('sha256').update(payload).digest('hex');
}

export class TreasuryExposureSnapshotStore {
  private readonly rows = new Map<string, TreasuryExposureSnapshot>();
  private head: string | null = null;

  seal(input: { readonly dashboard: TreasuryRiskDashboard; readonly sealedAt: UtcInstant }): TreasuryExposureSnapshot {
    const snapshotId = `tes:${randomUUID()}`;
    const digestSha256 = stableDigest(input.dashboard);
    const row = Object.freeze({
      snapshotId,
      digestSha256,
      dashboard: input.dashboard,
      sealedAt: input.sealedAt,
      priorSnapshotId: this.head,
    });
    this.rows.set(snapshotId, row);
    this.head = snapshotId;
    return row;
  }

  get(snapshotId: string): TreasuryRiskDashboard | undefined {
    return this.rows.get(snapshotId)?.dashboard;
  }

  list(): readonly TreasuryExposureSnapshot[] {
    return Object.freeze([...this.rows.values()]);
  }
}