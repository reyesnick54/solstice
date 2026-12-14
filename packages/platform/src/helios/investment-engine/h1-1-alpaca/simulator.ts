import type { Clock } from '@solstice/config';
import type { UtcInstant } from '@solstice/domain';

import { HELIOS_INVESTMENT_ENGINE_SCHEMA, optionInstrumentId } from '../taxonomy.ts';
import { buildContractLookupId, parseOptionContract, validateCoveredOptionOrder } from './covered-only.ts';
import type {
  AlpacaAccountSnapshot,
  AlpacaOptionContract,
  AlpacaOptionLifecycleEvent,
  AlpacaOptionOrderRecord,
  AlpacaOptionOrderRequest,
  AlpacaOptionQuote,
} from './types.ts';
import { AlpacaTransportError, type AlpacaTransport } from './transport.ts';

type SimContractMeta = AlpacaOptionContract & { readonly deltaMilli: number };

/**
 * In-memory Alpaca paper broker with single-leg listed options.
 * Tests inject this transport; it never performs real network I/O.
 */
export class SimulatedAlpacaBroker implements AlpacaTransport {
  private readonly clock: Clock;
  private cashMinor: bigint;
  private readonly equity = new Map<string, bigint>();
  private readonly shortOptions = new Map<string, bigint>();
  private readonly contracts = new Map<string, SimContractMeta>();
  private readonly orders = new Map<string, AlpacaOptionOrderRecord>();
  private readonly lifecycle: AlpacaOptionLifecycleEvent[] = [];
  private orderSeq = 0;
  private eventSeq = 0;

  constructor(input: {
    readonly clock: Clock;
    readonly initialCashMinor?: bigint;
    readonly seedContracts?: readonly SimContractMeta[];
  }) {
    this.clock = input.clock;
    this.cashMinor = input.initialCashMinor ?? 1_000_000_00n;
    for (const row of input.seedContracts ?? []) {
      this.contracts.set(row.contractId, row);
    }
  }

  seedEquity(symbol: string, shares: bigint): void {
    this.equity.set(symbol, shares);
  }

  setCashMinorUnits(cashMinor: bigint): void {
    this.cashMinor = cashMinor;
  }

  seedContract(meta: SimContractMeta): void {
    this.contracts.set(meta.contractId, meta);
  }

  listOptionContracts(input: {
    readonly underlying: string;
    readonly expiryFrom: string;
    readonly expiryTo: string;
    readonly optionType?: 'CALL' | 'PUT';
  }): Promise<readonly AlpacaOptionContract[]> {
    const rows: AlpacaOptionContract[] = [];
    for (const row of this.contracts.values()) {
      if (row.underlyingSymbol !== input.underlying) continue;
      if (input.optionType && row.optionType !== input.optionType) continue;
      if (row.expiryDate < input.expiryFrom || row.expiryDate > input.expiryTo) continue;
      rows.push(row);
    }
    return Promise.resolve(Object.freeze(rows.sort((a, b) => a.strikeMinorUnits.localeCompare(b.strikeMinorUnits))));
  }

  getOptionQuotes(input: { readonly contractIds: readonly string[] }): Promise<readonly AlpacaOptionQuote[]> {
    const now = this.clock.now();
    const out: AlpacaOptionQuote[] = [];
    for (const id of input.contractIds) {
      const c = this.contracts.get(id);
      if (!c) continue;
      const mid = 150n;
      out.push(
        Object.freeze({
          schema: HELIOS_INVESTMENT_ENGINE_SCHEMA,
          contractId: id,
          bidMinorUnits: (mid - 5n).toString(),
          askMinorUnits: (mid + 5n).toString(),
          deltaMilli: c.deltaMilli,
          asOf: now,
          simulation: true,
        }),
      );
    }
    return Promise.resolve(Object.freeze(out));
  }

  async submitOptionOrder(request: AlpacaOptionOrderRequest): Promise<AlpacaOptionOrderRecord> {
    const existing = this.orders.get(request.clientOrderId);
    if (existing) {
      return existing;
    }
    const contract = parseOptionContract(request.contractId, this.contracts.get(request.contractId));
    const view = this.positionView(0n, {});
    const check = validateCoveredOptionOrder({
      request,
      contract,
      positions: view,
      ...(request.cspAllowedUnderlyings
        ? { cspAllowedUnderlyings: request.cspAllowedUnderlyings }
        : {}),
    });
    if (!check.ok) {
      throw new AlpacaTransportError('REJECTED', check.violation.message);
    }

    const contracts = BigInt(request.contracts);
    this.orderSeq += 1;
    const brokerOrderId = `alp_ord_${String(this.orderSeq).padStart(8, '0')}`;
    const premium = request.limitPriceMinorUnits ? BigInt(request.limitPriceMinorUnits) : 150n;
    const premiumTotal = premium * contracts;

    if (request.side === 'sell_to_open') {
      const prev = this.shortOptions.get(request.contractId) ?? 0n;
      this.shortOptions.set(request.contractId, prev + contracts);
      this.cashMinor += premiumTotal;
    } else {
      const prev = this.shortOptions.get(request.contractId) ?? 0n;
      this.shortOptions.set(request.contractId, prev - contracts);
      this.cashMinor -= premiumTotal;
    }

    const record: AlpacaOptionOrderRecord = Object.freeze({
      clientOrderId: request.clientOrderId,
      brokerOrderId,
      contractId: request.contractId,
      side: request.side,
      contracts: request.contracts,
      status: 'FILLED',
      filledContracts: request.contracts,
      premiumMinorUnits: premiumTotal.toString(),
      currency: contract.currency,
    });
    this.orders.set(request.clientOrderId, record);
    return record;
  }

  getAccountSnapshot(): Promise<AlpacaAccountSnapshot> {
    const equityPositions: Record<string, string> = {};
    for (const [k, v] of this.equity.entries()) {
      equityPositions[k] = v.toString();
    }
    const shortOptionContracts: Record<string, string> = {};
    for (const [k, v] of this.shortOptions.entries()) {
      if (v !== 0n) shortOptionContracts[k] = v.toString();
    }
    return Promise.resolve(
      Object.freeze({
        schema: HELIOS_INVESTMENT_ENGINE_SCHEMA,
        cashMinorUnits: this.cashMinor.toString(),
        currency: 'USD',
        equityPositions,
        shortOptionContracts,
        asOf: this.clock.now(),
        simulation: true,
      }),
    );
  }

  pullOptionLifecycleEvents(input: { readonly since: string }): Promise<readonly AlpacaOptionLifecycleEvent[]> {
    return Promise.resolve(
      Object.freeze(this.lifecycle.filter((e) => e.occurredAt >= input.since)),
    );
  }

  /** Apply assignment at expiry for short options still open. */
  expireAndAssignAt(input: {
    readonly contractId: string;
    readonly spotMinorUnits: bigint;
    readonly occurredAt: UtcInstant;
  }): AlpacaOptionLifecycleEvent {
    const open = this.shortOptions.get(input.contractId) ?? 0n;
    if (open <= 0n) {
      throw new Error('no short position to lifecycle');
    }
    const contract = parseOptionContract(input.contractId, this.contracts.get(input.contractId));
    const strike = BigInt(contract.strikeMinorUnits);
    this.shortOptions.set(input.contractId, 0n);
    this.eventSeq += 1;

    if (contract.optionType === 'CALL') {
      if (input.spotMinorUnits <= strike) {
        const ev = this.makeLifecycle('EXPIRED_WORTHLESS', contract, open, 0n, 0n, input.occurredAt);
        this.lifecycle.push(ev);
        return ev;
      }
      const shareDelta = -open * 100n;
      const cashDelta = input.spotMinorUnits * 100n * open;
      const held = this.equity.get(contract.underlyingSymbol) ?? 0n;
      this.equity.set(contract.underlyingSymbol, held + shareDelta);
      this.cashMinor += cashDelta;
      const ev = this.makeLifecycle('ASSIGNED', contract, open, cashDelta, shareDelta, input.occurredAt);
      this.lifecycle.push(ev);
      return ev;
    }

    // PUT
    if (input.spotMinorUnits >= strike) {
      const ev = this.makeLifecycle('EXPIRED_WORTHLESS', contract, open, 0n, 0n, input.occurredAt);
      this.lifecycle.push(ev);
      return ev;
    }
    const shareDelta = open * 100n;
    const cashDelta = -(strike * 100n * open);
    const held = this.equity.get(contract.underlyingSymbol) ?? 0n;
    this.equity.set(contract.underlyingSymbol, held + shareDelta);
    this.cashMinor += cashDelta;
    const ev = this.makeLifecycle('ASSIGNED', contract, open, cashDelta, shareDelta, input.occurredAt);
    this.lifecycle.push(ev);
    return ev;
  }

  positionView(lockedCashMinorUnits: bigint, lockedShares: Readonly<Record<string, bigint>>): {
    readonly cashMinorUnits: bigint;
    readonly equityShares: Readonly<Record<string, bigint>>;
    readonly shortOptionContracts: Readonly<Record<string, bigint>>;
    readonly lockedCashMinorUnits: bigint;
    readonly lockedShares: Readonly<Record<string, bigint>>;
  } {
    const equityShares: Record<string, bigint> = {};
    for (const [k, v] of this.equity.entries()) equityShares[k] = v;
    const shortOptionContracts: Record<string, bigint> = {};
    for (const [k, v] of this.shortOptions.entries()) shortOptionContracts[k] = v;
    return Object.freeze({
      cashMinorUnits: this.cashMinor,
      equityShares,
      shortOptionContracts,
      lockedCashMinorUnits,
      lockedShares,
    });
  }

  private makeLifecycle(
    kind: AlpacaOptionLifecycleEvent['kind'],
    contract: AlpacaOptionContract,
    contracts: bigint,
    cashDeltaMinorUnits: bigint,
    shareDeltaUnits: bigint,
    occurredAt: UtcInstant,
  ): AlpacaOptionLifecycleEvent {
    return Object.freeze({
      schema: HELIOS_INVESTMENT_ENGINE_SCHEMA,
      eventId: `alp_opt_evt_${String(++this.eventSeq).padStart(6, '0')}`,
      kind,
      contractId: contract.contractId,
      contracts: contracts.toString(),
      underlyingSymbol: contract.underlyingSymbol,
      cashDeltaMinorUnits: cashDeltaMinorUnits.toString(),
      shareDeltaUnits: shareDeltaUnits.toString(),
      occurredAt,
      simulation: true,
    });
  }
}

export function seedSpyCallChain(input: {
  readonly clock: Clock;
  readonly underlying?: string;
  readonly expiryDate: string;
  readonly strikesMinor: readonly string[];
  readonly deltaMilli: number;
}): SimulatedAlpacaBroker {
  const underlying = input.underlying ?? 'SPY';
  const broker = new SimulatedAlpacaBroker({ clock: input.clock });
  for (const strike of input.strikesMinor) {
    const contractId = buildContractLookupId(underlying, 'CALL', input.expiryDate, strike);
    broker.seedContract({
      schema: HELIOS_INVESTMENT_ENGINE_SCHEMA,
      contractId,
      underlyingSymbol: underlying,
      optionType: 'CALL',
      expiryDate: input.expiryDate,
      strikeMinorUnits: strike,
      currency: 'USD',
      shareMultiplier: '100',
      deltaMilli: input.deltaMilli,
    });
  }
  return broker;
}

export function seedBroadEtfPut(input: {
  readonly clock: Clock;
  readonly symbol: string;
  readonly expiryDate: string;
  readonly strikeMinor: string;
  readonly deltaMilli: number;
}): SimulatedAlpacaBroker {
  const broker = new SimulatedAlpacaBroker({ clock: input.clock });
  const contractId = optionInstrumentId({
    underlying: input.symbol,
    optionType: 'PUT',
    expiryDate: input.expiryDate,
    strikeMinorUnits: input.strikeMinor,
  });
  broker.seedContract({
    schema: HELIOS_INVESTMENT_ENGINE_SCHEMA,
    contractId,
    underlyingSymbol: input.symbol,
    optionType: 'PUT',
    expiryDate: input.expiryDate,
    strikeMinorUnits: input.strikeMinor,
    currency: 'USD',
    shareMultiplier: '100',
    deltaMilli: input.deltaMilli,
  });
  return broker;
}