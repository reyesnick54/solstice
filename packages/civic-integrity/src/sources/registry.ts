import type { CivicSourceAdmissionRecord } from './types.ts';

export type CivicSourceRegistry = Readonly<{
  byId: ReadonlyMap<string, CivicSourceAdmissionRecord>;
}>;

export function createCivicSourceRegistry(records: readonly CivicSourceAdmissionRecord[]): CivicSourceRegistry {
  const byId = new Map<string, CivicSourceAdmissionRecord>();
  for (const record of records) {
    if (byId.has(record.sourceId)) {
      throw new Error(`duplicate civic source id ${record.sourceId}`);
    }
    byId.set(record.sourceId, Object.freeze(record));
  }
  return Object.freeze({ byId });
}

export function requireAdmittedSource(registry: CivicSourceRegistry, sourceId: string): CivicSourceAdmissionRecord {
  const record = registry.byId.get(sourceId);
  if (!record) {
    throw new Error(`source not admitted: ${sourceId}`);
  }
  return record;
}