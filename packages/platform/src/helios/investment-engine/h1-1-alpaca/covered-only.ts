import { OPTION_CONTRACT_SHARE_MULTIPLIER, optionInstrumentId } from '../taxonomy.ts';
import type { AlpacaOptionContract, AlpacaOptionOrderRequest } from './types.ts';

export type CoveredOnlyPositionView = {
  readonly cashMinorUnits: bigint;
  readonly equityShares: Readonly<Record<string, bigint>>;
  readonly shortOptionContracts: Readonly<Record<string, bigint>>;
  readonly lockedCashMinorUnits: bigint;
  readonly lockedShares: Readonly<Record<string, bigint>>;
};

export type CoveredOnlyViolation = {
  readonly code:
    | 'NAKED_OPTION'
    | 'INSUFFICIENT_SHARES_FOR_COVERED_CALL'
    | 'INSUFFICIENT_CASH_FOR_CSP'
    | 'UNSUPPORTED_ORDER_SIDE'
    | 'NOT_BROAD_ETF';
  readonly message: string;
};

function parseContracts(value: string): bigint {
  const n = BigInt(value);
  if (n <= 0n) {
    throw new Error('contracts must be positive');
  }
  return n;
}

function parseMinor(value: string): bigint {
  return BigInt(value);
}

function sharesRequired(contracts: bigint): bigint {
  return contracts * OPTION_CONTRACT_SHARE_MULTIPLIER;
}

function cashRequiredForPut(strikeMinor: bigint, contracts: bigint): bigint {
  return strikeMinor * OPTION_CONTRACT_SHARE_MULTIPLIER * contracts;
}

export function parseOptionContract(contractId: string, contract?: AlpacaOptionContract): AlpacaOptionContract {
  if (contract) {
    return contract;
  }
  const parts = contractId.split(':');
  if (parts.length !== 5 || parts[0] !== 'OPTION') {
    throw new Error(`invalid option contract id ${contractId}`);
  }
  return {
    schema: 'sunrey.helios.investment-engine.v1',
    contractId,
    underlyingSymbol: parts[1]!,
    optionType: parts[2] as 'CALL' | 'PUT',
    expiryDate: parts[3]!,
    strikeMinorUnits: parts[4]!,
    currency: 'USD',
    shareMultiplier: '100',
  };
}

export function validateCoveredOptionOrder(input: {
  readonly request: AlpacaOptionOrderRequest;
  readonly contract: AlpacaOptionContract;
  readonly positions: CoveredOnlyPositionView;
  readonly cspAllowedUnderlyings?: readonly string[];
}): { readonly ok: true } | { readonly ok: false; readonly violation: CoveredOnlyViolation } {
  const contracts = parseContracts(input.request.contracts);
  if (input.request.side !== 'sell_to_open' && input.request.side !== 'buy_to_close') {
    return {
      ok: false,
      violation: { code: 'UNSUPPORTED_ORDER_SIDE', message: `unsupported side ${input.request.side}` },
    };
  }

  if (input.request.side === 'buy_to_close') {
    const shortOpen = input.positions.shortOptionContracts[input.request.contractId] ?? 0n;
    if (shortOpen < contracts) {
      return {
        ok: false,
        violation: { code: 'NAKED_OPTION', message: 'buy_to_close exceeds short open contracts' },
      };
    }
    return { ok: true };
  }

  // sell_to_open — must be fully collateralized
  if (input.contract.optionType === 'CALL') {
    const underlying = input.contract.underlyingSymbol;
    const held =
      (input.positions.equityShares[underlying] ?? 0n) - (input.positions.lockedShares[underlying] ?? 0n);
    const need = sharesRequired(contracts);
    if (held < need) {
      return {
        ok: false,
        violation: {
          code: 'INSUFFICIENT_SHARES_FOR_COVERED_CALL',
          message: `need ${need} shares of ${underlying}, available ${held}`,
        },
      };
    }
    return { ok: true };
  }

  if (input.contract.optionType === 'PUT') {
    const allowed = input.cspAllowedUnderlyings ?? [];
    if (!allowed.includes(input.contract.underlyingSymbol)) {
      return {
        ok: false,
        violation: { code: 'NOT_BROAD_ETF', message: `${input.contract.underlyingSymbol} not in CSP universe` },
      };
    }
    const strike = parseMinor(input.contract.strikeMinorUnits);
    const needCash = cashRequiredForPut(strike, contracts);
    const available =
      (input.positions.cashMinorUnits ?? 0n) -
      (input.positions.lockedCashMinorUnits ?? 0n);
    if (available < needCash) {
      return {
        ok: false,
        violation: {
          code: 'INSUFFICIENT_CASH_FOR_CSP',
          message: `need ${needCash} minor cash collateral, available ${available}`,
        },
      };
    }
    return { ok: true };
  }

  return { ok: false, violation: { code: 'NAKED_OPTION', message: 'unsupported option type' } };
}

export function buildContractLookupId(
  underlying: string,
  optionType: 'CALL' | 'PUT',
  expiryDate: string,
  strikeMinorUnits: string,
): string {
  return optionInstrumentId({
    underlying,
    optionType,
    expiryDate,
    strikeMinorUnits,
  });
}