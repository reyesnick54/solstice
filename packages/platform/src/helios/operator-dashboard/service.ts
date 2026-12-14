import { randomUUID } from 'node:crypto';

import type { Clock } from '@solstice/config';
import type { UtcInstant } from '@solstice/domain';

import { Exec13KillSwitchRegistry } from '../execution-connectivity/exec13/kill-switch.ts';
import type { Exec13KillSwitchMode, Exec13KillSwitchScope } from '../execution-connectivity/exec13/taxonomy.ts';
import {
  HELIOS_OPERATOR_DASHBOARD_SCHEMA,
  HELIOS_OPERATOR_KILL_REASON_CODES,
  type HeliosExecutionLabel,
  type HeliosOperatorKillReasonCode,
  type HeliosOperatorKillScope,
} from './taxonomy.ts';
import type {
  HeliosOperatorAuditRecord,
  HeliosOperatorFillRow,
  HeliosOperatorKillInput,
  HeliosOperatorMandateApprovalInput,
  HeliosOperatorMutationResult,
  HeliosOperatorOrderRow,
  HeliosOperatorPortfolioView,
  HeliosOperatorRearmInput,
  HeliosOperatorResearchMemoRow,
  HeliosOperatorStatusView,
  HeliosOperatorStrategyRow,
} from './types.ts';

export type HeliosOperatorDeskBinding = {
  readonly deskId: string;
  readonly venueId: string;
  readonly executionLabel: HeliosExecutionLabel;
  readonly runnerHealthy: boolean;
  readonly killSwitchEngaged: () => boolean;
  readonly lastCycleAt: () => UtcInstant | null;
  readonly snapshotPortfolio?: () => {
    readonly cashMinorUnits: string;
    readonly currency: string;
    readonly positions: readonly {
      readonly instrumentId: string;
      readonly assetClass: string;
      readonly quantityUnits: string;
      readonly valueMinorUnits: string;
    }[];
    readonly asOf: UtcInstant;
  };
};

export type HeliosOperatorDashboardBindings = {
  readonly clock: Clock;
  readonly defaultExecutionLabel: HeliosExecutionLabel;
  readonly desks: readonly HeliosOperatorDeskBinding[];
  readonly killSwitchRegistry: Exec13KillSwitchRegistry;
  readonly dataSources: readonly { readonly sourceId: string; readonly lastObservationAt: UtcInstant | null }[];
  readonly aiBudgetMinorUnits: string;
  readonly aiSpentTodayMinorUnits: string;
  readonly aiBudgetCurrency: string;
  readonly orders: readonly HeliosOperatorOrderRow[];
  readonly fills: readonly HeliosOperatorFillRow[];
  readonly strategies: readonly HeliosOperatorStrategyRow[];
  readonly researchMemos: readonly HeliosOperatorResearchMemoRow[];
  readonly lastCycleAt: UtcInstant | null;
  readonly runnerHealthy: boolean;
};

function scopeToExec13(scope: HeliosOperatorKillScope): Exec13KillSwitchScope {
  switch (scope) {
    case 'GLOBAL':
      return 'global';
    case 'STRATEGY':
      return 'strategy';
    case 'VENUE':
      return 'provider';
    default:
      return 'global';
  }
}

function targetForScope(scope: HeliosOperatorKillScope, target: string): string {
  if (scope === 'GLOBAL') {
    return 'GLOBAL';
  }
  return target;
}

function killModeForReason(_reason: HeliosOperatorKillReasonCode): Exec13KillSwitchMode {
  return 'FAIL_SAFE';
}

export class HeliosOperatorDashboardService {
  private readonly bindings: HeliosOperatorDashboardBindings;
  private readonly auditLog: HeliosOperatorAuditRecord[] = [];

  constructor(bindings: HeliosOperatorDashboardBindings) {
    this.bindings = bindings;
  }

  listAudit(): readonly HeliosOperatorAuditRecord[] {
    return Object.freeze([...this.auditLog]);
  }

  status(requestId: string): HeliosOperatorStatusView {
    const now = this.bindings.clock.now();
    const active = this.bindings.killSwitchRegistry.listActive();
    return Object.freeze({
      schema: HELIOS_OPERATOR_DASHBOARD_SCHEMA,
      requestId,
      runnerHealthy: this.bindings.runnerHealthy,
      desks: Object.freeze(
        this.bindings.desks.map((desk) =>
          Object.freeze({
            deskId: desk.deskId,
            venueId: desk.venueId,
            executionLabel: desk.executionLabel,
            runnerHealthy: desk.runnerHealthy,
            killSwitchEngaged: desk.killSwitchEngaged(),
            lastCycleAt: desk.lastCycleAt()?.toString() ?? null,
          }),
        ),
      ),
      killSwitches: Object.freeze(
        active.map((row) =>
          Object.freeze({
            killSwitchId: row.killSwitchId,
            scope: exec13ScopeToOperator(row.scope),
            target: row.target,
            reasonCode: operatorKillReasonFromRegistry(row.reason),
            engagedAt: row.activatedAt,
            executionLabel: this.bindings.defaultExecutionLabel,
          }),
        ),
      ),
      lastCycleAt: this.bindings.lastCycleAt?.toString() ?? null,
      dataFreshness: Object.freeze(
        this.bindings.dataSources.map((source) => {
          const stale =
            source.lastObservationAt === null ||
            Date.parse(now) - Date.parse(source.lastObservationAt) > 15 * 60 * 1000;
          return Object.freeze({
            sourceId: source.sourceId,
            executionLabel: this.bindings.defaultExecutionLabel,
            lastObservationAt: source.lastObservationAt?.toString() ?? null,
            stale,
          });
        }),
      ),
      aiSpendToday: Object.freeze({
        executionLabel: this.bindings.defaultExecutionLabel,
        spentMinorUnits: this.bindings.aiSpentTodayMinorUnits,
        budgetMinorUnits: this.bindings.aiBudgetMinorUnits,
        currency: this.bindings.aiBudgetCurrency,
      }),
    });
  }

  portfolio(requestId: string): HeliosOperatorPortfolioView {
    const desk = this.bindings.desks[0];
    const snap = desk?.snapshotPortfolio?.();
    if (!desk || !snap) {
      return Object.freeze({
        schema: HELIOS_OPERATOR_DASHBOARD_SCHEMA,
        requestId,
        cashMinorUnits: '0',
        currency: 'USD',
        positions: Object.freeze([]),
        executionLabel: this.bindings.defaultExecutionLabel,
        asOf: this.bindings.clock.now(),
      });
    }
    return Object.freeze({
      schema: HELIOS_OPERATOR_DASHBOARD_SCHEMA,
      requestId,
      cashMinorUnits: snap.cashMinorUnits,
      currency: snap.currency,
      executionLabel: desk.executionLabel,
      asOf: snap.asOf,
      positions: Object.freeze(
        snap.positions.map((row) =>
          Object.freeze({
            venueId: desk.venueId,
            assetClass: row.assetClass,
            instrumentId: row.instrumentId,
            quantityUnits: row.quantityUnits,
            valueMinorUnits: row.valueMinorUnits,
            currency: snap.currency,
            executionLabel: desk.executionLabel,
          }),
        ),
      ),
    });
  }

  orders(): readonly HeliosOperatorOrderRow[] {
    return this.bindings.orders;
  }

  fills(): readonly HeliosOperatorFillRow[] {
    return this.bindings.fills;
  }

  strategies(): readonly HeliosOperatorStrategyRow[] {
    return this.bindings.strategies;
  }

  research(): readonly HeliosOperatorResearchMemoRow[] {
    return this.bindings.researchMemos;
  }

  kill(requestId: string, input: HeliosOperatorKillInput): HeliosOperatorMutationResult {
    const execScope = scopeToExec13(input.scope);
    const target = targetForScope(input.scope, input.target);
    const activatedAt = this.bindings.clock.now();
    const record = this.bindings.killSwitchRegistry.activate({
      scope: execScope,
      target,
      mode: killModeForReason(input.reasonCode),
      reason: input.reasonCode,
      actorKind: 'HUMAN_OPERATOR',
      activatedAt,
    });
    const audit = this.pushAudit('KILL_SWITCH_ENGAGED', input.actorId, {
      killSwitchId: record.killSwitchId,
      scope: input.scope,
      target,
      reasonCode: input.reasonCode,
      ...(input.note ? { note: input.note } : {}),
    });
    return Object.freeze({
      schema: 'sunrey.helios.operator-dashboard.mutation.v1',
      requestId,
      accepted: true as const,
      audit,
    });
  }

  rearm(requestId: string, input: HeliosOperatorRearmInput): HeliosOperatorMutationResult | { readonly error: 'NOT_FOUND' } {
    const deactivated = this.bindings.killSwitchRegistry.deactivate({
      killSwitchId: input.killSwitchId,
      actorKind: 'HUMAN_OPERATOR',
    });
    if (!deactivated.ok) {
      return Object.freeze({ error: 'NOT_FOUND' as const });
    }
    const audit = this.pushAudit('KILL_SWITCH_DISENGAGED', input.actorId, {
      killSwitchId: input.killSwitchId,
      reasonCode: input.reasonCode,
    });
    return Object.freeze({
      schema: 'sunrey.helios.operator-dashboard.mutation.v1',
      requestId,
      accepted: true as const,
      audit,
    });
  }

  approveMandate(requestId: string, input: HeliosOperatorMandateApprovalInput): HeliosOperatorMutationResult {
    const audit = this.pushAudit('MANDATE_APPROVAL_RECORDED', input.actorId, {
      mandateId: input.mandateId,
      workOrderId: input.workOrderId,
      reasonCode: input.reasonCode,
    });
    return Object.freeze({
      schema: 'sunrey.helios.operator-dashboard.mutation.v1',
      requestId,
      accepted: true as const,
      audit,
    });
  }

  private pushAudit(
    kind: HeliosOperatorAuditRecord['kind'],
    actorId: string,
    detail: Readonly<Record<string, string>>,
  ): HeliosOperatorAuditRecord {
    const row = Object.freeze({
      auditId: `hoa_${randomUUID()}`,
      kind,
      occurredAt: this.bindings.clock.now(),
      actorId,
      executionLabel: this.bindings.defaultExecutionLabel,
      detail: Object.freeze({ ...detail }),
    });
    this.auditLog.push(row);
    return row;
  }
}

function operatorKillReasonFromRegistry(reason: string): HeliosOperatorKillReasonCode {
  if ((HELIOS_OPERATOR_KILL_REASON_CODES as readonly string[]).includes(reason)) {
    return reason as HeliosOperatorKillReasonCode;
  }
  return 'OPERATOR_MANUAL_HALT';
}

function exec13ScopeToOperator(scope: Exec13KillSwitchScope): HeliosOperatorKillScope {
  switch (scope) {
    case 'global':
      return 'GLOBAL';
    case 'strategy':
      return 'STRATEGY';
    case 'provider':
      return 'VENUE';
    default:
      return 'GLOBAL';
  }
}