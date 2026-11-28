import type { SpendabilityDecision } from './types.ts';

export type SpendabilityAuditSnapshot = {
  readonly decisions: readonly SpendabilityDecision[];
  readonly latestTwinHash: string | null;
};

export class SpendabilityDecisionStore {
  private readonly decisions = new Map<string, SpendabilityDecision>();
  private latestTwinHash: string | null = null;

  record(decision: SpendabilityDecision): void {
    this.decisions.set(decision.decisionId, Object.freeze({ ...decision }));
  }

  get(decisionId: string): SpendabilityDecision | undefined {
    return this.decisions.get(decisionId);
  }

  listByRequest(requestId: string): readonly SpendabilityDecision[] {
    return [...this.decisions.values()].filter((d) => d.requestId === requestId);
  }

  setLatestTwinHash(hash: string): void {
    this.latestTwinHash = hash;
  }

  getLatestTwinHash(): string | null {
    return this.latestTwinHash;
  }

  snapshot(): SpendabilityAuditSnapshot {
    return Object.freeze({
      decisions: Object.freeze([...this.decisions.values()]),
      latestTwinHash: this.latestTwinHash,
    });
  }

  /** Reconstruct a decision for audit — same inputs must yield same decision hash. */
  reconstruct(decisionId: string): SpendabilityDecision | undefined {
    const row = this.decisions.get(decisionId);
    if (!row) {
      return undefined;
    }
    return Object.freeze({ ...row });
  }
}