import type {
  HeliosExecutionLabel,
  HeliosOperatorAuditKind,
  HeliosOperatorKillReasonCode,
  HeliosOperatorKillScope,
} from './taxonomy.ts';

export type HeliosOperatorDeskHealth = {
  readonly deskId: string;
  readonly venueId: string;
  readonly executionLabel: HeliosExecutionLabel;
  readonly runnerHealthy: boolean;
  readonly killSwitchEngaged: boolean;
  readonly lastCycleAt: string | null;
};

export type HeliosOperatorDataFreshness = {
  readonly sourceId: string;
  readonly executionLabel: HeliosExecutionLabel;
  readonly lastObservationAt: string | null;
  readonly stale: boolean;
};

export type HeliosOperatorAiSpend = {
  readonly executionLabel: HeliosExecutionLabel;
  readonly spentMinorUnits: string;
  readonly budgetMinorUnits: string;
  readonly currency: string;
};

export type HeliosOperatorStatusView = {
  readonly schema: 'sunrey.helios.operator-dashboard.v1';
  readonly requestId: string;
  readonly runnerHealthy: boolean;
  readonly desks: readonly HeliosOperatorDeskHealth[];
  readonly killSwitches: readonly {
    readonly killSwitchId: string;
    readonly scope: HeliosOperatorKillScope;
    readonly target: string;
    readonly reasonCode: HeliosOperatorKillReasonCode;
    readonly engagedAt: string;
    readonly executionLabel: HeliosExecutionLabel;
  }[];
  readonly lastCycleAt: string | null;
  readonly dataFreshness: readonly HeliosOperatorDataFreshness[];
  readonly aiSpendToday: HeliosOperatorAiSpend;
};

export type HeliosOperatorPositionRow = {
  readonly venueId: string;
  readonly assetClass: string;
  readonly instrumentId: string;
  readonly quantityUnits: string;
  readonly valueMinorUnits: string;
  readonly currency: string;
  readonly executionLabel: HeliosExecutionLabel;
};

export type HeliosOperatorPortfolioView = {
  readonly schema: 'sunrey.helios.operator-dashboard.v1';
  readonly requestId: string;
  readonly cashMinorUnits: string;
  readonly currency: string;
  readonly positions: readonly HeliosOperatorPositionRow[];
  readonly executionLabel: HeliosExecutionLabel;
  readonly asOf: string;
};

export type HeliosOperatorOrderRow = {
  readonly orderId: string;
  readonly venueId: string;
  readonly instrumentId: string;
  readonly side: string;
  readonly status: string;
  readonly quantityUnits: string;
  readonly executionLabel: HeliosExecutionLabel;
  readonly createdAt: string;
};

export type HeliosOperatorFillRow = {
  readonly fillId: string;
  readonly orderId: string;
  readonly venueId: string;
  readonly quantityUnits: string;
  readonly priceMinorUnits: string;
  readonly feeMinorUnits: string;
  readonly executionLabel: HeliosExecutionLabel;
  readonly filledAt: string;
};

export type HeliosOperatorStrategyRow = {
  readonly strategyId: string;
  readonly version: string;
  readonly state: string;
  readonly capitalCapMinorUnits: string;
  readonly currency: string;
  readonly openPositionCount: number;
  readonly realizedMinorUnits: string;
  readonly unrealizedMinorUnits: string;
  readonly forwardEvidenceStatus: string;
  readonly executionLabel: HeliosExecutionLabel;
};

export type HeliosOperatorResearchMemoRow = {
  readonly memoId: string;
  readonly modelId: string;
  readonly createdAt: string;
  readonly evidenceRefs: readonly string[];
  readonly overlayFlags: readonly string[];
  readonly executionLabel: HeliosExecutionLabel;
};

export type HeliosOperatorKillInput = {
  readonly scope: HeliosOperatorKillScope;
  readonly target: string;
  readonly reasonCode: HeliosOperatorKillReasonCode;
  readonly actorId: string;
  readonly note?: string;
};

export type HeliosOperatorRearmInput = {
  readonly killSwitchId: string;
  readonly reasonCode: HeliosOperatorKillReasonCode;
  readonly actorId: string;
};

export type HeliosOperatorMandateApprovalInput = {
  readonly mandateId: string;
  readonly workOrderId: string;
  readonly reasonCode: string;
  readonly actorId: string;
};

export type HeliosOperatorAuditRecord = {
  readonly auditId: string;
  readonly kind: HeliosOperatorAuditKind;
  readonly occurredAt: string;
  readonly actorId: string;
  readonly executionLabel: HeliosExecutionLabel;
  readonly detail: Readonly<Record<string, string>>;
};

export type HeliosOperatorMutationResult = {
  readonly schema: 'sunrey.helios.operator-dashboard.mutation.v1';
  readonly requestId: string;
  readonly accepted: true;
  readonly audit: HeliosOperatorAuditRecord;
};