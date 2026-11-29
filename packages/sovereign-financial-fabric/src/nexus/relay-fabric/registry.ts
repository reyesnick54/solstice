import type { RelayOperatorRecord, NexusRelayOperationalStatus } from './types.ts';

export class RelayOperatorRegistry {
  private readonly byId = new Map<string, RelayOperatorRecord>();

  register(record: RelayOperatorRecord): void {
    if (this.byId.has(record.relayId)) {
      throw new Error(`relay ${record.relayId} already registered`);
    }
    this.byId.set(record.relayId, Object.freeze({ ...record }));
  }

  updateStatus(relayId: string, status: NexusRelayOperationalStatus, revocationEvidenceRef?: string): void {
    const current = this.require(relayId);
    const { revocationEvidenceRef: _prior, ...base } = current;
    const next =
      revocationEvidenceRef !== undefined
        ? { ...base, operationalStatus: status, revocationEvidenceRef }
        : _prior !== undefined
          ? { ...base, operationalStatus: status, revocationEvidenceRef: _prior }
          : { ...base, operationalStatus: status };
    this.byId.set(relayId, Object.freeze(next as RelayOperatorRecord));
  }

  recordAvailability(relayId: string, sample: RelayOperatorRecord['availabilityHistory'][number]): void {
    const current = this.require(relayId);
    const history = [...current.availabilityHistory, sample].slice(-64);
    this.byId.set(relayId, Object.freeze({ ...current, availabilityHistory: Object.freeze(history) }));
  }

  list(): readonly RelayOperatorRecord[] {
    return Object.freeze([...this.byId.values()]);
  }

  listAdmitted(): readonly RelayOperatorRecord[] {
    return Object.freeze(this.list().filter((row) => row.operationalStatus === 'ADMITTED'));
  }

  get(relayId: string): RelayOperatorRecord | null {
    return this.byId.get(relayId) ?? null;
  }

  require(relayId: string): RelayOperatorRecord {
    const row = this.get(relayId);
    if (!row) {
      throw new Error(`unknown relay ${relayId}`);
    }
    return row;
  }
}