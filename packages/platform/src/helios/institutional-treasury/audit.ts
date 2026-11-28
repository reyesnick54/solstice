import type { UtcInstant } from '../../../../domain/src/time.ts';
import type { RecommendationDisposition, RecommendationKind } from './taxonomy.ts';
import type { TreasuryRecommendationId } from './ids.ts';

export type RecommendationAuditEvent = {
  readonly recommendationId: TreasuryRecommendationId;
  readonly institutionId: string;
  readonly kind: RecommendationKind;
  readonly disposition: RecommendationDisposition;
  readonly actorId: string;
  readonly recordedAt: UtcInstant;
  readonly hadShortfall: boolean;
  readonly evidenceRefs: readonly string[];
  readonly note: string;
};

export class InMemoryTreasuryRecommendationAuditLog {
  #events: RecommendationAuditEvent[] = [];

  record(event: RecommendationAuditEvent): void {
    this.#events.push(Object.freeze({ ...event, evidenceRefs: Object.freeze([...event.evidenceRefs]) }));
  }

  list(): readonly RecommendationAuditEvent[] {
    return Object.freeze([...this.#events]);
  }

  snapshot(): readonly RecommendationAuditEvent[] {
    return this.list();
  }
}