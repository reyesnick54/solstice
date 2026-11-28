import type { TenantId } from './ids.ts';
import type {
  AccountSequenceCursor,
  InstitutionalAccountState,
  InstitutionalFinancialObservation,
  InstitutionalLedgerTwinSnapshot,
  SequenceAnomaly,
} from './clt-types.ts';

export type LedgerTwinStoreSnapshot = {
  readonly observations: readonly InstitutionalFinancialObservation[];
  readonly accountStates: readonly InstitutionalAccountState[];
  readonly stateHistory: readonly InstitutionalAccountState[];
  readonly anomalies: readonly SequenceAnomaly[];
  readonly cursors: readonly AccountSequenceCursor[];
  readonly snapshots: readonly InstitutionalLedgerTwinSnapshot[];
};

function cursorKey(cursor: Pick<AccountSequenceCursor, 'institutionId' | 'tenantId' | 'pseudonymousAccountRef'>): string {
  return `${cursor.institutionId}|${cursor.tenantId}|${cursor.pseudonymousAccountRef}`;
}

function accountStateKey(state: Pick<InstitutionalAccountState, 'institutionId' | 'tenantId' | 'pseudonymousAccountRef'>): string {
  return `${state.institutionId}|${state.tenantId}|${state.pseudonymousAccountRef}`;
}

export class CryptographicLedgerTwinStore {
  private readonly observations = new Map<string, InstitutionalFinancialObservation>();
  private readonly observationOrder: string[] = [];
  private readonly currentByAccount = new Map<string, InstitutionalAccountState>();
  private readonly historyByAccount = new Map<string, InstitutionalAccountState[]>();
  private readonly anomalies: SequenceAnomaly[] = [];
  private readonly cursors = new Map<string, AccountSequenceCursor>();
  private readonly snapshots = new Map<string, InstitutionalLedgerTwinSnapshot>();
  private readonly snapshotOrder: string[] = [];

  appendObservation(row: InstitutionalFinancialObservation): void {
    if (this.observations.has(row.observationId)) {
      throw new Error('observation id already present');
    }
    this.observations.set(row.observationId, row);
    this.observationOrder.push(row.observationId);
  }

  listObservationsForTenant(tenantId: TenantId): readonly InstitutionalFinancialObservation[] {
    return this.observationOrder
      .map((id) => this.observations.get(id)!)
      .filter((row) => row.tenantId === tenantId);
  }

  listObservationsForAccount(
    tenantId: TenantId,
    ref: InstitutionalAccountState['pseudonymousAccountRef'],
  ): readonly InstitutionalFinancialObservation[] {
    return this.listObservationsForTenant(tenantId).filter((row) => row.pseudonymousAccountRef === ref);
  }

  putCurrentState(state: InstitutionalAccountState): void {
    const key = accountStateKey(state);
    this.currentByAccount.set(key, state);
    const hist = this.historyByAccount.get(key) ?? [];
    hist.push(state);
    this.historyByAccount.set(key, hist);
  }

  getCurrentState(
    tenantId: TenantId,
    ref: InstitutionalAccountState['pseudonymousAccountRef'],
  ): InstitutionalAccountState | undefined {
    for (const state of this.currentByAccount.values()) {
      if (state.tenantId === tenantId && state.pseudonymousAccountRef === ref) {
        return state;
      }
    }
    return undefined;
  }

  listCurrentStates(tenantId: TenantId): readonly InstitutionalAccountState[] {
    return [...this.currentByAccount.values()].filter((row) => row.tenantId === tenantId);
  }

  listStateHistory(
    tenantId: TenantId,
    ref: InstitutionalAccountState['pseudonymousAccountRef'],
  ): readonly InstitutionalAccountState[] {
    const rows: InstitutionalAccountState[] = [];
    for (const hist of this.historyByAccount.values()) {
      rows.push(...hist.filter((s) => s.tenantId === tenantId && s.pseudonymousAccountRef === ref));
    }
    return rows;
  }

  appendAnomaly(row: SequenceAnomaly): void {
    this.anomalies.push(row);
  }

  listAnomalies(tenantId: TenantId): readonly SequenceAnomaly[] {
    const obsIds = new Set(this.listObservationsForTenant(tenantId).map((o) => o.observationId));
    return this.anomalies.filter((a) => obsIds.has(a.observationId));
  }

  putCursor(cursor: AccountSequenceCursor): void {
    this.cursors.set(cursorKey(cursor), cursor);
  }

  getCursor(cursor: AccountSequenceCursor): AccountSequenceCursor | undefined {
    return this.cursors.get(cursorKey(cursor));
  }

  putSnapshot(row: InstitutionalLedgerTwinSnapshot): void {
    if (this.snapshots.has(row.snapshotId)) {
      throw new Error('snapshot id already present');
    }
    this.snapshots.set(row.snapshotId, row);
    this.snapshotOrder.push(row.snapshotId);
  }

  listSnapshots(tenantId: TenantId): readonly InstitutionalLedgerTwinSnapshot[] {
    return this.snapshotOrder
      .map((id) => this.snapshots.get(id)!)
      .filter((row) => row.tenantId === tenantId);
  }

  snapshot(): LedgerTwinStoreSnapshot {
    return Object.freeze({
      observations: this.observationOrder.map((id) => this.observations.get(id)!),
      accountStates: [...this.currentByAccount.values()],
      stateHistory: [...this.historyByAccount.values()].flat(),
      anomalies: [...this.anomalies],
      cursors: [...this.cursors.values()],
      snapshots: this.snapshotOrder.map((id) => this.snapshots.get(id)!),
    });
  }

  hydrate(from: LedgerTwinStoreSnapshot): void {
    for (const row of from.observations) {
      this.appendObservation(row);
    }
    for (const row of from.stateHistory) {
      const key = accountStateKey(row);
      const hist = this.historyByAccount.get(key) ?? [];
      if (!hist.some((h) => h.stateVersionId === row.stateVersionId)) {
        hist.push(row);
        this.historyByAccount.set(key, hist);
      }
    }
    for (const row of from.accountStates) {
      this.currentByAccount.set(accountStateKey(row), row);
    }
    for (const row of from.anomalies) {
      this.anomalies.push(row);
    }
    for (const row of from.cursors) {
      this.putCursor(row);
    }
    for (const row of from.snapshots) {
      this.putSnapshot(row);
    }
  }
}