import type { PeiConsumptionLedger, PeiConsumptionRecord, ProofOfEconomicIntent } from './types.ts';

export type PeiStoreSnapshot = {
  readonly proofs: ReadonlyMap<string, ProofOfEconomicIntent>;
  readonly nonceOwners: ReadonlyMap<string, string>;
  readonly consumption: ReadonlyMap<string, PeiConsumptionLedger>;
  readonly consumptionHistory: ReadonlyMap<string, readonly PeiConsumptionRecord[]>;
  readonly revokedProofIds: ReadonlySet<string>;
};

export class InMemoryPeiStore {
  private readonly proofs = new Map<string, ProofOfEconomicIntent>();
  private readonly nonceOwners = new Map<string, string>();
  private readonly consumption = new Map<string, PeiConsumptionLedger>();
  private readonly consumptionHistory = new Map<string, PeiConsumptionRecord[]>();
  private readonly revokedProofIds = new Set<string>();

  persistProof(proof: ProofOfEconomicIntent): void {
    const prior = this.proofs.get(proof.proofId);
    if (prior !== undefined && prior.intentCommitmentId !== proof.intentCommitmentId) {
      throw new Error('proof commitment is immutable');
    }
    const priorNonce = this.nonceOwners.get(proof.replay.nonce);
    if (priorNonce !== undefined && priorNonce !== proof.proofId) {
      throw new Error('nonce already bound to another proof');
    }
    this.nonceOwners.set(proof.replay.nonce, proof.proofId);
    this.proofs.set(proof.proofId, proof);
    if (!this.consumption.has(proof.proofId)) {
      this.consumption.set(
        proof.proofId,
        Object.freeze({
          proofId: proof.proofId,
          mode: proof.consumptionMode,
          limit: proof.consumptionLimit,
          consumedCount: '0',
          consumedAmountMinor: '0',
          revoked: false,
          expiredAt: null,
        }),
      );
    }
  }

  getProof(proofId: string): ProofOfEconomicIntent | null {
    return this.proofs.get(proofId) ?? null;
  }

  getConsumption(proofId: string): PeiConsumptionLedger | null {
    return this.consumption.get(proofId) ?? null;
  }

  appendConsumption(record: PeiConsumptionRecord): void {
    const ledger = this.consumption.get(record.proofId);
    if (ledger === undefined) {
      throw new Error('unknown proof for consumption');
    }
    const list = this.consumptionHistory.get(record.proofId) ?? [];
    list.push(Object.freeze({ ...record }));
    this.consumptionHistory.set(record.proofId, list);
  }

  updateConsumptionLedger(ledger: PeiConsumptionLedger): void {
    this.consumption.set(ledger.proofId, Object.freeze({ ...ledger }));
  }

  revokeProof(proofId: string): void {
    this.revokedProofIds.add(proofId);
    const ledger = this.consumption.get(proofId);
    if (ledger !== undefined) {
      this.consumption.set(proofId, Object.freeze({ ...ledger, revoked: true }));
    }
  }

  snapshot(): PeiStoreSnapshot {
    return Object.freeze({
      proofs: new Map(this.proofs),
      nonceOwners: new Map(this.nonceOwners),
      consumption: new Map(this.consumption),
      consumptionHistory: new Map(this.consumptionHistory),
      revokedProofIds: new Set(this.revokedProofIds),
    });
  }

  rehydrate(snapshot: PeiStoreSnapshot): void {
    this.proofs.clear();
    this.nonceOwners.clear();
    this.consumption.clear();
    this.consumptionHistory.clear();
    this.revokedProofIds.clear();
    for (const [id, proof] of snapshot.proofs) {
      this.proofs.set(id, proof);
    }
    for (const [nonce, owner] of snapshot.nonceOwners) {
      this.nonceOwners.set(nonce, owner);
    }
    for (const [id, ledger] of snapshot.consumption) {
      this.consumption.set(id, ledger);
    }
    for (const [id, hist] of snapshot.consumptionHistory) {
      this.consumptionHistory.set(id, [...hist]);
    }
    for (const id of snapshot.revokedProofIds) {
      this.revokedProofIds.add(id);
    }
  }
}