import type {
  HeliosCompanyTreasuryMandateLimits,
  HeliosCompanyTreasuryOrderType,
} from '@solstice/config';
import type { UtcInstant } from '@solstice/domain';

import type { HeliosCompanyTreasuryVenueId } from './taxonomy.ts';

export type MandateApproverSignature = {
  readonly approverName: string;
  readonly signedAt: UtcInstant;
};

export type CompanyTreasuryMandateVersion = {
  readonly mandateId: string;
  readonly version: number;
  readonly limits: HeliosCompanyTreasuryMandateLimits;
  readonly limitsHash: string;
  /** Two distinct named approvers must sign the limit package. */
  readonly mandateSignatures: readonly MandateApproverSignature[];
  /** Two distinct named approvers must sign live authorization for this version. */
  readonly liveSignatures: readonly MandateApproverSignature[];
};

export type PaperTradingRecord = {
  readonly deskId: string;
  readonly venueId: 'helios.venue.alpaca_paper';
  readonly tradingDays: number;
  readonly firstTradingDay: string;
  readonly lastTradingDay: string;
  readonly evidenceRef: string;
};

export type CompanyTreasuryDeskState = {
  readonly deskId: string;
  readonly venueId: HeliosCompanyTreasuryVenueId;
  readonly mandateId: string;
  readonly mandateVersion: number;
  readonly killSwitchEngaged: boolean;
  readonly killSwitchAutoTripped: boolean;
  readonly peakEquityMinor: bigint;
  readonly dayStartEquityMinor: bigint;
  readonly equityMinor: bigint;
  readonly deployedTotalMinor: bigint;
  readonly deployedByInstrument: Readonly<Record<string, bigint>>;
  readonly deployedByAssetClass: Readonly<Record<string, bigint>>;
  readonly deployedByStrategy: Readonly<Record<string, bigint>>;
  readonly cryptoExposureBps: number;
  readonly openOrderCount: number;
  readonly tradingDay: string;
};

export type CompanyTreasuryOrderProposal = {
  readonly instrumentId: string;
  readonly universeGroup: string;
  readonly assetClass: string;
  readonly strategyId: string;
  readonly side: 'BUY' | 'SELL';
  readonly orderType: HeliosCompanyTreasuryOrderType;
  readonly notionalMinor: bigint;
  readonly isCrypto: boolean;
};

export type CompanyTreasuryOrderDecision = {
  readonly permitted: boolean;
  readonly reasons: readonly string[];
};