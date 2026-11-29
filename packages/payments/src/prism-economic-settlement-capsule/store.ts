import { ESC_EVIDENCE_KIND, ESC_LIFECYCLE_EVIDENCE_KIND } from './constants.ts';
import type { EconomicSettlementCapsule, EscCapsuleLifecycleHistoryEntry } from './types.ts';

export type EscEvidenceSealer = {
  seal(kind: string, payload: unknown): { readonly evidenceId: string };
};

export type EscCapsuleStoreSnapshot = {
  readonly capsules: ReadonlyMap<string, EconomicSettlementCapsule>;
  readonly lifecycleHistory: ReadonlyMap<string, readonly EscCapsuleLifecycleHistoryEntry[]>;
  readonly nonceOwners: ReadonlyMap<string, string>;
  readonly idempotencyOwners: ReadonlyMap<string, string>;
  readonly executedCapsuleIds: ReadonlySet<string>;
  readonly revokedCapsuleIds: ReadonlySet<string>;
};

export class InMemoryEscCapsuleStore {
  private readonly capsules = new Map<string, EconomicSettlementCapsule>();
  private readonly lifecycleHistory = new Map<string, EscCapsuleLifecycleHistoryEntry[]>();
  private readonly nonceOwners = new Map<string, string>();
  private readonly idempotencyOwners = new Map<string, string>();
  private readonly executedCapsuleIds = new Set<string>();
  private readonly revokedCapsuleIds = new Set<string>();

  persistCapsule(capsule: EconomicSettlementCapsule): void {
    const prior = this.capsules.get(capsule.capsuleId);
    if (prior !== undefined && prior.materialTermsCommitment !== capsule.materialTermsCommitment) {
      throw new Error('material terms are immutable; issue a new capsule instead of mutating terms');
    }
    const priorNonceOwner = this.nonceOwners.get(capsule.replay.nonce);
    if (priorNonceOwner !== undefined && priorNonceOwner !== capsule.capsuleId) {
      throw new Error('nonce already consumed by another capsule');
    }
    this.nonceOwners.set(capsule.replay.nonce, capsule.capsuleId);
    const priorIdem = this.idempotencyOwners.get(capsule.idempotencyKey);
    if (priorIdem !== undefined && priorIdem !== capsule.capsuleId) {
      throw new Error('idempotency key already consumed by another capsule');
    }
    this.idempotencyOwners.set(capsule.idempotencyKey, capsule.capsuleId);
    this.capsules.set(capsule.capsuleId, capsule);
  }

  appendLifecycle(entry: EscCapsuleLifecycleHistoryEntry): void {
    const list = this.lifecycleHistory.get(entry.capsuleId) ?? [];
    list.push(Object.freeze({ ...entry }));
    this.lifecycleHistory.set(entry.capsuleId, list);
  }

  getCapsule(capsuleId: string): EconomicSettlementCapsule | null {
    return this.capsules.get(capsuleId) ?? null;
  }

  getLifecycleHistory(capsuleId: string): readonly EscCapsuleLifecycleHistoryEntry[] {
    return Object.freeze([...(this.lifecycleHistory.get(capsuleId) ?? [])]);
  }

  markExecuted(capsuleId: string): void {
    this.executedCapsuleIds.add(capsuleId);
  }

  revokeCapsule(capsuleId: string): void {
    this.revokedCapsuleIds.add(capsuleId);
  }

  snapshot(): EscCapsuleStoreSnapshot {
    return Object.freeze({
      capsules: new Map(this.capsules),
      lifecycleHistory: new Map(this.lifecycleHistory),
      nonceOwners: new Map(this.nonceOwners),
      idempotencyOwners: new Map(this.idempotencyOwners),
      executedCapsuleIds: new Set(this.executedCapsuleIds),
      revokedCapsuleIds: new Set(this.revokedCapsuleIds),
    });
  }

  rehydrate(snapshot: EscCapsuleStoreSnapshot): void {
    this.capsules.clear();
    this.lifecycleHistory.clear();
    this.nonceOwners.clear();
    this.idempotencyOwners.clear();
    this.executedCapsuleIds.clear();
    this.revokedCapsuleIds.clear();
    for (const [id, capsule] of snapshot.capsules) {
      this.capsules.set(id, capsule);
    }
    for (const [id, hist] of snapshot.lifecycleHistory) {
      this.lifecycleHistory.set(id, [...hist]);
    }
    for (const [nonce, owner] of snapshot.nonceOwners) {
      this.nonceOwners.set(nonce, owner);
    }
    for (const [key, owner] of snapshot.idempotencyOwners) {
      this.idempotencyOwners.set(key, owner);
    }
    for (const id of snapshot.executedCapsuleIds) {
      this.executedCapsuleIds.add(id);
    }
    for (const id of snapshot.revokedCapsuleIds) {
      this.revokedCapsuleIds.add(id);
    }
  }
}

export function sealCapsuleToEvidenceVault(vault: EscEvidenceSealer, capsule: EconomicSettlementCapsule): string {
  const record = vault.seal(ESC_EVIDENCE_KIND, {
    capsuleId: capsule.capsuleId,
    capsuleCommitmentId: capsule.capsuleCommitmentId,
    materialTermsCommitment: capsule.materialTermsCommitment,
    lifecycleStatus: capsule.lifecycleStatus,
    createdAt: capsule.createdAt,
  });
  return record.evidenceId;
}

export function sealEscLifecycleTransition(vault: EscEvidenceSealer, entry: EscCapsuleLifecycleHistoryEntry): string {
  const record = vault.seal(ESC_LIFECYCLE_EVIDENCE_KIND, {
    capsuleId: entry.capsuleId,
    fromStatus: entry.fromStatus,
    toStatus: entry.toStatus,
    transitionedAt: entry.transitionedAt,
    materialTermsCommitment: entry.materialTermsCommitment,
    reason: entry.reason,
  });
  return record.evidenceId;
}

export function rehydrateEscStoreFromVault(store: InMemoryEscCapsuleStore, vault: { list(): readonly { kind: string; payload: unknown }[] }): number {
  let count = 0;
  for (const row of vault.list()) {
    if (row.kind !== ESC_EVIDENCE_KIND) {
      continue;
    }
    const payload = row.payload as { capsuleId?: string };
    if (typeof payload.capsuleId !== 'string') {
      continue;
    }
    const capsule = store.getCapsule(payload.capsuleId);
    if (capsule !== null) {
      count += 1;
    }
  }
  return count;
}