import type { UtcInstant } from '@solstice/domain';

import { HELIOS_H1_ALPACA_PROVIDER_ID, HELIOS_INVESTMENT_ENGINE_SCHEMA } from '../taxonomy.ts';
import type { HeliosInvestmentCollateralLedger } from '../h1-8-mandate/collateral-lock.ts';
import { parseOptionContract, validateCoveredOptionOrder } from './covered-only.ts';
import type {
  AlpacaAccountSnapshot,
  AlpacaOptionContract,
  AlpacaOptionOrderRecord,
  AlpacaOptionOrderRequest,
  AlpacaOptionQuote,
} from './types.ts';
import { AlpacaTransportError, type AlpacaTransport } from './transport.ts';

export type AlpacaPaperAdapter = {
  readonly providerId: typeof HELIOS_H1_ALPACA_PROVIDER_ID;
  readonly schema: typeof HELIOS_INVESTMENT_ENGINE_SCHEMA;
  readonly liveProviderConnected: false;
  readonly listOptionContracts: AlpacaTransport['listOptionContracts'];
  readonly getOptionQuotes: AlpacaTransport['getOptionQuotes'];
  readonly getAccountSnapshot: () => Promise<AlpacaAccountSnapshot>;
  readonly submitCoveredOptionOrder: (input: {
    readonly request: Omit<AlpacaOptionOrderRequest, 'collateralReservationId'>;
    readonly collateralLedger: HeliosInvestmentCollateralLedger;
    readonly reservationId: string;
    readonly cspAllowedUnderlyings?: readonly string[];
    readonly lockedSharesForValidation?: Readonly<Record<string, bigint>>;
  }) => Promise<AlpacaOptionOrderRecord>;
};

export function createAlpacaPaperAdapter(transport: AlpacaTransport): AlpacaPaperAdapter {
  return Object.freeze({
    providerId: HELIOS_H1_ALPACA_PROVIDER_ID,
    schema: HELIOS_INVESTMENT_ENGINE_SCHEMA,
    liveProviderConnected: false,
    listOptionContracts: (q) => transport.listOptionContracts(q),
    getOptionQuotes: (q) => transport.getOptionQuotes(q),
    getAccountSnapshot: () => transport.getAccountSnapshot(),
    async submitCoveredOptionOrder(input) {
      const snapshot = await transport.getAccountSnapshot();
      const contractList = await transport.listOptionContracts({
        underlying: parseOptionContract(input.request.contractId).underlyingSymbol,
        expiryFrom: '1970-01-01',
        expiryTo: '2999-12-31',
      });
      const contract =
        contractList.find((c) => c.contractId === input.request.contractId) ??
        parseOptionContract(input.request.contractId);

      const equityShares: Record<string, bigint> = {};
      for (const [sym, qty] of Object.entries(snapshot.equityPositions)) {
        equityShares[sym] = BigInt(qty);
      }
      const shortOptionContracts: Record<string, bigint> = {};
      for (const [id, qty] of Object.entries(snapshot.shortOptionContracts)) {
        shortOptionContracts[id] = BigInt(qty);
      }

      const lock = input.collateralLedger.lockForOrder({
        reservationId: input.reservationId,
        contract,
        side: input.request.side,
        contracts: input.request.contracts,
      });
      if (!lock.ok) {
        throw new AlpacaTransportError('REJECTED', lock.message);
      }

      const activeLocks = input.collateralLedger.activeLocks();
      const lockedShares = { ...activeLocks.lockedShares, ...input.lockedSharesForValidation };
      const check = validateCoveredOptionOrder({
        request: { ...input.request, collateralReservationId: input.reservationId },
        contract,
        positions: {
          cashMinorUnits: BigInt(snapshot.cashMinorUnits),
          equityShares,
          shortOptionContracts,
          lockedCashMinorUnits: activeLocks.lockedCashMinor,
          lockedShares,
        },
        ...(input.cspAllowedUnderlyings
          ? { cspAllowedUnderlyings: input.cspAllowedUnderlyings }
          : {}),
      });
      if (!check.ok) {
        input.collateralLedger.release(input.reservationId, 'covered_check_failed');
        throw new AlpacaTransportError('REJECTED', check.violation.message);
      }

      try {
        const fullRequest: AlpacaOptionOrderRequest = {
          ...input.request,
          collateralReservationId: input.reservationId,
          ...(input.cspAllowedUnderlyings
            ? { cspAllowedUnderlyings: input.cspAllowedUnderlyings }
            : {}),
        };
        const record = await transport.submitOptionOrder(fullRequest);
        return record;
      } catch (error) {
        input.collateralLedger.release(input.reservationId, 'submit_failed');
        throw error;
      }
    },
  });
}

export function alpacaOptionOrderRequest(input: {
  readonly clientOrderId: string;
  readonly contractId: string;
  readonly side: AlpacaOptionOrderRequest['side'];
  readonly contracts: string;
  readonly limitPriceMinorUnits: string | null;
  readonly submittedAt: UtcInstant;
}): AlpacaOptionOrderRequest {
  return Object.freeze({
    schema: HELIOS_INVESTMENT_ENGINE_SCHEMA,
    clientOrderId: input.clientOrderId,
    contractId: input.contractId,
    side: input.side,
    contracts: input.contracts,
    limitPriceMinorUnits: input.limitPriceMinorUnits,
    collateralReservationId: 'pending',
    submittedAt: input.submittedAt,
    simulation: true,
  });
}