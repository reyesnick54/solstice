import type { Clock } from '../../../config/src/clock.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';
import type { SuspensionScope } from './taxonomy.ts';
import type { SuspensionRecord } from './types.ts';

export class CrossRailSuspensionRegistry {
  private readonly active = new Map<string, SuspensionRecord>();

  private key(scope: SuspensionScope, scopeKey: string): string {
    return `${scope}::${scopeKey}`;
  }

  suspend(input: {
    readonly suspensionId: string;
    readonly scope: SuspensionScope;
    readonly scopeKey: string;
    readonly reason: string;
    readonly clock: Clock;
  }): SuspensionRecord {
    const record: SuspensionRecord = Object.freeze({
      suspensionId: input.suspensionId,
      scope: input.scope,
      scopeKey: input.scopeKey,
      reason: input.reason,
      effectiveAt: input.clock.now(),
      liftedAt: null,
    });
    this.active.set(this.key(input.scope, input.scopeKey), record);
    return record;
  }

  lift(scope: SuspensionScope, scopeKey: string, liftedAt: UtcInstant): SuspensionRecord | null {
    const k = this.key(scope, scopeKey);
    const current = this.active.get(k);
    if (!current) {
      return null;
    }
    const next: SuspensionRecord = Object.freeze({ ...current, liftedAt });
    this.active.delete(k);
    return next;
  }

  isSuspended(scope: SuspensionScope, scopeKey: string): boolean {
    return this.active.has(this.key(scope, scopeKey));
  }

  list(): readonly SuspensionRecord[] {
    return Object.freeze([...this.active.values()]);
  }
}