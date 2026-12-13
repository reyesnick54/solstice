/**
 * HELIOS live-experiment risk policy. Deterministic; the AI cannot change it.
 * It decides whether a proposed order may go to the venue, and every reason
 * for a refusal is returned, not only the first.
 */

export type ExperimentMode = 'SHADOW' | 'APPROVE_EACH' | 'AUTONOMOUS';

export type ExperimentRiskLimits = {
  readonly allowedInstruments: readonly string[];
  /** Largest single order as a share of equity, in basis points (2500 = 25%). */
  readonly maxOrderBpsOfEquity: number;
  /** Instruments that may be held at once. */
  readonly maxOpenPositions: number;
  /** New buys stop after equity falls this far below the start of the UTC day. */
  readonly dailyLossLimitBps: number;
  /** New buys stop for good after equity falls this far below the starting equity. */
  readonly totalLossLimitBps: number;
  readonly maxOrdersPerHour: number;
  /** A quote older than this blocks trading. */
  readonly maxQuoteAgeMs: number;
  /** Most money the experiment may trade with, in quote minor units (cents). */
  readonly capitalCapMinorUnits: bigint;
  /** Fee headroom required on buys, in basis points of notional. */
  readonly feeReserveBps: number;
};

/** Starting proposals from the experiment plan. Nick confirms or changes them. */
export const DEFAULT_EXPERIMENT_LIMITS: ExperimentRiskLimits = Object.freeze({
  allowedInstruments: Object.freeze(['BTC_USD', 'ETH_USD']),
  maxOrderBpsOfEquity: 2_500,
  maxOpenPositions: 1,
  dailyLossLimitBps: 500,
  totalLossLimitBps: 2_000,
  maxOrdersPerHour: 10,
  maxQuoteAgeMs: 60_000,
  capitalCapMinorUnits: 50_000n, // $500
  feeReserveBps: 100,
});

export type ExperimentOrderContext = {
  readonly mode: ExperimentMode;
  readonly killSwitchEngaged: boolean;
  readonly instrumentId: string;
  readonly side: 'BUY' | 'SELL';
  readonly quantityUnits: bigint;
  readonly orderMinUnits: bigint | null;
  /** Estimated order value at the current quote, cents. */
  readonly notionalMinorUnits: bigint;
  readonly equityMinorUnits: bigint;
  readonly startEquityMinorUnits: bigint;
  readonly dayStartEquityMinorUnits: bigint;
  /** Cash not already reserved for other open buys, cents. */
  readonly availableCashMinorUnits: bigint;
  /** Units of this instrument held now. */
  readonly heldUnits: bigint;
  /** Units of this instrument already committed to open sell orders. */
  readonly committedSellUnits: bigint;
  /** Instruments with a non-zero holding (or an open buy), excluding this one. */
  readonly otherOpenPositions: number;
  readonly ordersInLastHour: number;
  /** Age of the latest quote in ms, or null when there is none. */
  readonly quoteAgeMs: number | null;
  readonly approved: boolean;
};

export type ExperimentDecisionOutcome = 'ALLOW' | 'NEEDS_APPROVAL' | 'SHADOW_ONLY' | 'BLOCK';

export type ExperimentDecision = {
  readonly outcome: ExperimentDecisionOutcome;
  readonly reasons: readonly string[];
};

function lossBps(reference: bigint, now: bigint): bigint {
  if (reference <= 0n || now >= reference) return 0n;
  return ((reference - now) * 10_000n) / reference;
}

export function evaluateExperimentOrder(limits: ExperimentRiskLimits, ctx: ExperimentOrderContext): ExperimentDecision {
  const block: string[] = [];

  if (ctx.killSwitchEngaged) block.push('KILL_SWITCH_ENGAGED');
  if (!limits.allowedInstruments.includes(ctx.instrumentId)) block.push('INSTRUMENT_NOT_ALLOWED');
  if (ctx.quantityUnits <= 0n) block.push('QUANTITY_NOT_POSITIVE');
  if (ctx.orderMinUnits !== null && ctx.quantityUnits < ctx.orderMinUnits) block.push('BELOW_VENUE_MINIMUM');
  if (ctx.quoteAgeMs === null) block.push('NO_QUOTE');
  else if (ctx.quoteAgeMs > limits.maxQuoteAgeMs) block.push('QUOTE_STALE');
  if (ctx.ordersInLastHour >= limits.maxOrdersPerHour) block.push('ORDER_RATE_LIMIT');

  const totalLoss = lossBps(ctx.startEquityMinorUnits, ctx.equityMinorUnits);
  const dailyLoss = lossBps(ctx.dayStartEquityMinorUnits, ctx.equityMinorUnits);
  const totalHalt = totalLoss >= BigInt(limits.totalLossLimitBps);
  const dailyHalt = dailyLoss >= BigInt(limits.dailyLossLimitBps);

  if (ctx.side === 'BUY') {
    if (totalHalt) block.push('TOTAL_LOSS_LIMIT_HALT');
    if (dailyHalt) block.push('DAILY_LOSS_LIMIT_HALT');
    const sizingEquity = ctx.equityMinorUnits < limits.capitalCapMinorUnits ? ctx.equityMinorUnits : limits.capitalCapMinorUnits;
    const maxOrder = (sizingEquity * BigInt(limits.maxOrderBpsOfEquity)) / 10_000n;
    if (ctx.notionalMinorUnits > maxOrder) block.push('ORDER_TOO_LARGE_FOR_EQUITY');
    const withFees = ctx.notionalMinorUnits + (ctx.notionalMinorUnits * BigInt(limits.feeReserveBps)) / 10_000n;
    if (withFees > ctx.availableCashMinorUnits) block.push('INSUFFICIENT_CASH');
    if (ctx.heldUnits === 0n && ctx.otherOpenPositions >= limits.maxOpenPositions) block.push('MAX_OPEN_POSITIONS');
  } else {
    // Sells only reduce exposure: allowed under loss halts, never beyond what is held.
    if (ctx.quantityUnits + ctx.committedSellUnits > ctx.heldUnits) block.push('SELL_EXCEEDS_HOLDING');
  }

  if (block.length > 0) return Object.freeze({ outcome: 'BLOCK', reasons: Object.freeze(block) });
  if (ctx.mode === 'SHADOW') return Object.freeze({ outcome: 'SHADOW_ONLY', reasons: Object.freeze(['SHADOW_MODE']) });
  if (ctx.mode === 'APPROVE_EACH' && !ctx.approved) {
    return Object.freeze({ outcome: 'NEEDS_APPROVAL', reasons: Object.freeze(['APPROVAL_REQUIRED']) });
  }
  return Object.freeze({ outcome: 'ALLOW', reasons: Object.freeze([]) });
}
