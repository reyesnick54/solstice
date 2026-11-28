/**
 * SFF3-018 — three-institution settlement simulator seed (simulation only).
 */

import type { InstitutionCapabilityManifest } from '../types.ts';
import {
  SIM_INSTITUTIONAL_LIABILITY_ACCOUNT_ID,
  SIM_USD_LIABILITY_MINOR_UNITS,
} from '../programmable-deposits/fixtures.ts';
import {
  SIM_BANK_NORTH_ID,
  SIM_BANK_SOUTH_ID,
  SIM_BANK_WEST_ID,
} from './fixtures.ts';
import { BankSimulatorAdapter } from './adapter.ts';
import { InstitutionSimulationState } from './state.ts';

export type SimulatedTreasuryAgent = {
  readonly agentId: string;
  readonly institutionId: string;
  readonly mandateRef: string;
  readonly transactionLimitMinorUnits: bigint;
  readonly dailyRemainingMinorUnits: bigint;
};

export type SimulatedPaymentProvider = {
  readonly providerId: string;
  readonly displayName: string;
  readonly supportedCurrencies: readonly string[];
  readonly availability: 'AVAILABLE' | 'DEGRADED' | 'UNAVAILABLE';
};

export type SeededMultiInstitutionSimulators = {
  readonly north: { readonly adapter: BankSimulatorAdapter; readonly state: InstitutionSimulationState };
  readonly south: { readonly adapter: BankSimulatorAdapter; readonly state: InstitutionSimulationState };
  readonly west: { readonly adapter: BankSimulatorAdapter; readonly state: InstitutionSimulationState };
  readonly treasuryAgents: readonly SimulatedTreasuryAgent[];
  readonly paymentProviders: readonly SimulatedPaymentProvider[];
};

export type SeededSimulatorPair = Pick<SeededMultiInstitutionSimulators, 'north' | 'south'>;

export function seedMultiInstitutionSimulator(manifests: {
  readonly north: InstitutionCapabilityManifest;
  readonly south: InstitutionCapabilityManifest;
  readonly west: InstitutionCapabilityManifest;
}): SeededMultiInstitutionSimulators {
  const northState = new InstitutionSimulationState(SIM_BANK_NORTH_ID);
  northState.addAccount({
    ref: { institutionId: SIM_BANK_NORTH_ID, accountId: 'acct-north-001', currency: 'GBP' },
    accountName: 'North Operating',
    status: 'OPEN',
    restrictions: Object.freeze([]),
    ledgerBalanceMinorUnits: 1_250_000n,
    holdsMinorUnits: 50_000n,
  });
  northState.addAccount({
    ref: { institutionId: SIM_BANK_NORTH_ID, accountId: 'acct-north-eur', currency: 'EUR' },
    accountName: 'North EUR Pool',
    status: 'OPEN',
    restrictions: Object.freeze([]),
    ledgerBalanceMinorUnits: 500_000n,
    holdsMinorUnits: 0n,
  });
  northState.addAccount({
    ref: { institutionId: SIM_BANK_NORTH_ID, accountId: 'acct-north-usd', currency: 'USD' },
    accountName: 'North USD Correspondent',
    status: 'OPEN',
    restrictions: Object.freeze([]),
    ledgerBalanceMinorUnits: 800_000n,
    holdsMinorUnits: 0n,
  });
  northState.appendEvent({
    ref: { institutionId: SIM_BANK_NORTH_ID, accountId: 'acct-north-001', currency: 'GBP' },
    direction: 'CREDIT',
    amountMinorUnits: 10_000n,
    bookingStatus: 'BOOKED',
    narrative: 'Inbound treasury sweep',
    providerTimestampUtc: '2026-11-01T09:00:00.000Z',
  });

  const southState = new InstitutionSimulationState(SIM_BANK_SOUTH_ID);
  southState.flags.delayedSettlement = true;
  southState.addAccount({
    ref: { institutionId: SIM_BANK_SOUTH_ID, accountId: 'acct-south-001', currency: 'USD' },
    accountName: 'South Settlement',
    status: 'OPEN',
    restrictions: Object.freeze([]),
    ledgerBalanceMinorUnits: 3_400_000n,
    holdsMinorUnits: 100_000n,
  });
  southState.addAccount({
    ref: { institutionId: SIM_BANK_SOUTH_ID, accountId: 'acct-south-mxn', currency: 'MXN' },
    accountName: 'South MXN Pool',
    status: 'RESTRICTED',
    restrictions: Object.freeze(['FX_ONLY']),
    ledgerBalanceMinorUnits: 900_000n,
    holdsMinorUnits: 0n,
  });
  southState.addAccount({
    ref: {
      institutionId: SIM_BANK_SOUTH_ID,
      accountId: SIM_INSTITUTIONAL_LIABILITY_ACCOUNT_ID,
      currency: 'USD',
    },
    accountName: 'South Institutional USD Liability (SFF3-017)',
    status: 'OPEN',
    restrictions: Object.freeze(['PROGRAMMABLE_DEPOSIT_ONLY']),
    ledgerBalanceMinorUnits: SIM_USD_LIABILITY_MINOR_UNITS,
    holdsMinorUnits: 0n,
  });
  southState.appendEvent({
    ref: { institutionId: SIM_BANK_SOUTH_ID, accountId: 'acct-south-001', currency: 'USD' },
    direction: 'DEBIT',
    amountMinorUnits: 2_500n,
    bookingStatus: 'PENDING',
    narrative: 'Pending wire out',
    providerTimestampUtc: '2026-11-02T14:30:00.000Z',
  });

  const westState = new InstitutionSimulationState(SIM_BANK_WEST_ID);
  westState.addAccount({
    ref: { institutionId: SIM_BANK_WEST_ID, accountId: 'acct-west-eur', currency: 'EUR' },
    accountName: 'West EUR Treasury',
    status: 'OPEN',
    restrictions: Object.freeze([]),
    ledgerBalanceMinorUnits: 2_100_000n,
    holdsMinorUnits: 25_000n,
  });
  westState.addAccount({
    ref: { institutionId: SIM_BANK_WEST_ID, accountId: 'acct-west-usd', currency: 'USD' },
    accountName: 'West USD Operating',
    status: 'OPEN',
    restrictions: Object.freeze([]),
    ledgerBalanceMinorUnits: 1_600_000n,
    holdsMinorUnits: 0n,
  });
  westState.addAccount({
    ref: { institutionId: SIM_BANK_WEST_ID, accountId: 'acct-west-gbp', currency: 'GBP' },
    accountName: 'West GBP Programmable Deposit',
    status: 'OPEN',
    restrictions: Object.freeze(['PROGRAMMABLE_DEPOSIT_ONLY']),
    ledgerBalanceMinorUnits: 750_000n,
    holdsMinorUnits: 0n,
  });

  const treasuryAgents = Object.freeze([
    Object.freeze({
      agentId: 'agent:helios-north-treasury',
      institutionId: SIM_BANK_NORTH_ID,
      mandateRef: 'mandate:north-treasury-v1',
      transactionLimitMinorUnits: 500_000n,
      dailyRemainingMinorUnits: 250_000n,
    }),
    Object.freeze({
      agentId: 'agent:helios-west-treasury',
      institutionId: SIM_BANK_WEST_ID,
      mandateRef: 'mandate:west-treasury-v1',
      transactionLimitMinorUnits: 400_000n,
      dailyRemainingMinorUnits: 200_000n,
    }),
  ]);

  const paymentProviders = Object.freeze([
    Object.freeze({
      providerId: 'sim-provider-sepa',
      displayName: 'Simulated SEPA RT',
      supportedCurrencies: Object.freeze(['EUR']),
      availability: 'AVAILABLE' as const,
    }),
    Object.freeze({
      providerId: 'sim-provider-swift',
      displayName: 'Simulated SWIFT GPI',
      supportedCurrencies: Object.freeze(['USD', 'GBP']),
      availability: 'AVAILABLE' as const,
    }),
    Object.freeze({
      providerId: 'sim-provider-fx-bridge',
      displayName: 'Simulated FX Bridge',
      supportedCurrencies: Object.freeze(['USD', 'EUR', 'GBP']),
      availability: 'DEGRADED' as const,
    }),
  ]);

  return Object.freeze({
    north: {
      state: northState,
      adapter: new BankSimulatorAdapter({
        adapterId: 'atlas-sim-bank-north-adapter',
        institutionId: SIM_BANK_NORTH_ID,
        state: northState,
        manifest: manifests.north,
      }),
    },
    south: {
      state: southState,
      adapter: new BankSimulatorAdapter({
        adapterId: 'atlas-sim-bank-south-adapter',
        institutionId: SIM_BANK_SOUTH_ID,
        state: southState,
        manifest: manifests.south,
      }),
    },
    west: {
      state: westState,
      adapter: new BankSimulatorAdapter({
        adapterId: 'atlas-sim-bank-west-adapter',
        institutionId: SIM_BANK_WEST_ID,
        state: westState,
        manifest: manifests.west,
      }),
    },
    treasuryAgents,
    paymentProviders,
  });
}

/** @deprecated Use seedMultiInstitutionSimulator; retains north/south pair for compatibility. */
export function seedSimulatorInstitutions(manifests: {
  readonly north: InstitutionCapabilityManifest;
  readonly south: InstitutionCapabilityManifest;
}): SeededSimulatorPair {
  const westManifest = manifests.north;
  const seeded = seedMultiInstitutionSimulator({ ...manifests, west: westManifest });
  return Object.freeze({ north: seeded.north, south: seeded.south });
}