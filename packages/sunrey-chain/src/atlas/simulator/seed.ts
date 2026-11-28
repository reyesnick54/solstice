/**
 * Seed simulated institution accounts and events.
 */

import type { InstitutionCapabilityManifest } from '../types.ts';
import { SIM_INSTITUTIONAL_LIABILITY_ACCOUNT_ID, SIM_USD_LIABILITY_MINOR_UNITS } from '../programmable-deposits/fixtures.ts';
import { SIM_BANK_NORTH_ID, SIM_BANK_SOUTH_ID } from './fixtures.ts';
import { BankSimulatorAdapter } from './adapter.ts';
import { InstitutionSimulationState } from './state.ts';

export type SeededSimulatorPair = {
  readonly north: { readonly adapter: BankSimulatorAdapter; readonly state: InstitutionSimulationState };
  readonly south: { readonly adapter: BankSimulatorAdapter; readonly state: InstitutionSimulationState };
};

export function seedSimulatorInstitutions(manifests: {
  readonly north: InstitutionCapabilityManifest;
  readonly south: InstitutionCapabilityManifest;
}): SeededSimulatorPair {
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
  northState.appendEvent({
    ref: { institutionId: SIM_BANK_NORTH_ID, accountId: 'acct-north-001', currency: 'GBP' },
    direction: 'CREDIT',
    amountMinorUnits: 10_000n,
    bookingStatus: 'BOOKED',
    narrative: 'Inbound treasury sweep',
    providerTimestampUtc: '2026-11-01T09:00:00.000Z',
  });

  const southState = new InstitutionSimulationState(SIM_BANK_SOUTH_ID);
  southState.addAccount({
    ref: { institutionId: SIM_BANK_SOUTH_ID, accountId: 'acct-south-001', currency: 'USD' },
    accountName: 'South Settlement',
    status: 'OPEN',
    restrictions: Object.freeze([]),
    ledgerBalanceMinorUnits: 3_400_000n,
    holdsMinorUnits: 100_000n,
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
  southState.addAccount({
    ref: { institutionId: SIM_BANK_SOUTH_ID, accountId: 'acct-south-mxn', currency: 'MXN' },
    accountName: 'South MXN Pool',
    status: 'RESTRICTED',
    restrictions: Object.freeze(['FX_ONLY']),
    ledgerBalanceMinorUnits: 900_000n,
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
  });
}