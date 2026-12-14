import type { UtcInstant } from '@solstice/domain';

import { HELIOS_INVESTMENT_ENGINE_SCHEMA } from '../taxonomy.ts';

export type AlpacaOptionType = 'CALL' | 'PUT';

export type AlpacaOptionContract = {
  readonly schema: typeof HELIOS_INVESTMENT_ENGINE_SCHEMA;
  readonly contractId: string;
  readonly underlyingSymbol: string;
  readonly optionType: AlpacaOptionType;
  readonly expiryDate: string;
  readonly strikeMinorUnits: string;
  readonly currency: string;
  readonly shareMultiplier: string;
};

export type AlpacaOptionQuote = {
  readonly schema: typeof HELIOS_INVESTMENT_ENGINE_SCHEMA;
  readonly contractId: string;
  readonly bidMinorUnits: string;
  readonly askMinorUnits: string;
  readonly deltaMilli: number;
  readonly asOf: UtcInstant;
  readonly simulation: true;
};

export type AlpacaOptionOrderSide = 'sell_to_open' | 'buy_to_close';

export type AlpacaOptionOrderRequest = {
  readonly schema: typeof HELIOS_INVESTMENT_ENGINE_SCHEMA;
  readonly clientOrderId: string;
  readonly contractId: string;
  readonly side: AlpacaOptionOrderSide;
  readonly contracts: string;
  readonly limitPriceMinorUnits: string | null;
  readonly collateralReservationId: string;
  readonly cspAllowedUnderlyings?: readonly string[];
  readonly submittedAt: UtcInstant;
  readonly simulation: true;
};

export type AlpacaOptionOrderStatus = 'ACCEPTED' | 'FILLED' | 'REJECTED' | 'CANCELLED';

export type AlpacaOptionOrderRecord = {
  readonly clientOrderId: string;
  readonly brokerOrderId: string;
  readonly contractId: string;
  readonly side: AlpacaOptionOrderSide;
  readonly contracts: string;
  readonly status: AlpacaOptionOrderStatus;
  readonly filledContracts: string;
  readonly premiumMinorUnits: string | null;
  readonly currency: string;
};

export type AlpacaOptionLifecycleKind = 'EXPIRED_WORTHLESS' | 'ASSIGNED' | 'EXERCISED';

export type AlpacaOptionLifecycleEvent = {
  readonly schema: typeof HELIOS_INVESTMENT_ENGINE_SCHEMA;
  readonly eventId: string;
  readonly kind: AlpacaOptionLifecycleKind;
  readonly contractId: string;
  readonly contracts: string;
  readonly underlyingSymbol: string;
  readonly cashDeltaMinorUnits: string;
  readonly shareDeltaUnits: string;
  readonly occurredAt: UtcInstant;
  readonly simulation: true;
};

export type AlpacaAccountSnapshot = {
  readonly schema: typeof HELIOS_INVESTMENT_ENGINE_SCHEMA;
  readonly cashMinorUnits: string;
  readonly currency: string;
  readonly equityPositions: Readonly<Record<string, string>>;
  readonly shortOptionContracts: Readonly<Record<string, string>>;
  readonly asOf: UtcInstant;
  readonly simulation: true;
};