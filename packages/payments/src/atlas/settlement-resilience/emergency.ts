import {
  ATLAS_SETTLEMENT_RESILIENCE_POSTURE,
} from './constants.ts';
import type { EmergencyPauseRecord, EmergencyPauseScope } from './types.ts';

export const EMERGENCY_ERASES_OBLIGATIONS = false as const;
export const EMERGENCY_DESTROYS_EVIDENCE = false as const;

export class AtlasSettlementEmergencyControls {
  private readonly pauses = new Map<string, EmergencyPauseRecord>();
  private sequence = 0;

  readonly posture = ATLAS_SETTLEMENT_RESILIENCE_POSTURE;

  pause(input: {
    readonly scope: EmergencyPauseScope;
    readonly reason: string;
    readonly createdAt: string;
    readonly createdBy: string;
  }): EmergencyPauseRecord {
    this.sequence += 1;
    const pauseId = `atlas_pause_${this.sequence}`;
    const record: EmergencyPauseRecord = Object.freeze({
      pauseId,
      scope: input.scope,
      reason: input.reason,
      createdAt: input.createdAt,
      createdBy: input.createdBy,
      active: true,
      obligationsPreserved: true,
      evidenceDestroyed: false,
    });
    this.pauses.set(pauseId, record);
    return record;
  }

  resume(pauseId: string, resumedAt: string, resumedBy: string): EmergencyPauseRecord | undefined {
    const existing = this.pauses.get(pauseId);
    if (!existing || !existing.active) {
      return existing;
    }
    const next: EmergencyPauseRecord = Object.freeze({
      ...existing,
      active: false,
      reason: `${existing.reason}; resumed at ${resumedAt} by ${resumedBy}`,
    });
    this.pauses.set(pauseId, next);
    return next;
  }

  listActive(): readonly EmergencyPauseRecord[] {
    return [...this.pauses.values()].filter((row) => row.active);
  }

  isPaused(input: {
    readonly institutionId?: string;
    readonly currency?: string;
    readonly providerId?: string;
    readonly routeId?: string;
    readonly capabilityId?: string;
    readonly marketId?: string;
    readonly accountGroupId?: string;
  }): boolean {
    for (const pause of this.listActive()) {
      switch (pause.scope.kind) {
        case 'INSTITUTION':
          if (input.institutionId === pause.scope.institutionId) {
            return true;
          }
          break;
        case 'CURRENCY':
          if (input.currency === pause.scope.currency) {
            return true;
          }
          break;
        case 'PROVIDER':
          if (input.providerId === pause.scope.providerId) {
            return true;
          }
          break;
        case 'SETTLEMENT_ROUTE':
          if (input.routeId === pause.scope.routeId) {
            return true;
          }
          break;
        case 'FINANCIAL_CAPABILITY':
          if (input.capabilityId === pause.scope.capabilityId) {
            return true;
          }
          break;
        case 'NATIVE_EXCHANGE_MARKET':
          if (input.marketId === pause.scope.marketId) {
            return true;
          }
          break;
        case 'ACCOUNT_GROUP':
          if (input.accountGroupId === pause.scope.accountGroupId) {
            return true;
          }
          break;
        default:
          break;
      }
    }
    return false;
  }
}