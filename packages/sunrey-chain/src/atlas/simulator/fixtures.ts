/**
 * Fixture institutions for ATLAS bank simulator.
 */

import { asJurisdiction } from '../../../../domain/src/jurisdiction.ts';
import { secretRef } from '../../../../security/src/secrets.ts';
import type { RegisterInstitutionInput } from '../registry.ts';

export const SIM_BANK_NORTH_ID = 'inst:sim-bank-north' as const;
export const SIM_BANK_SOUTH_ID = 'inst:sim-bank-south' as const;
export const SIM_BANK_WEST_ID = 'inst:sim-bank-west' as const;

const READ_CAPS = [
  'ACCOUNT_INFORMATION',
  'BALANCE_INFORMATION',
  'TRANSACTION_HISTORY',
  'SETTLEMENT_CONFIRMATION',
  'RECONCILIATION',
] as const;

export function simBankNorthRegistration(nowUtc: string): RegisterInstitutionInput {
  return {
    institutionId: SIM_BANK_NORTH_ID,
    legalEntityId: 'le_sim_bank_north_ltd',
    displayName: 'Simulated Bank North',
    classification: 'BANK',
    jurisdiction: asJurisdiction('GB'),
    regulatoryStatusRefs: Object.freeze(['reg:sim:gb-bank-candidate']),
    supportedCurrencies: Object.freeze(['GBP', 'EUR', 'USD']),
    permittedCapabilities: Object.freeze([...READ_CAPS, 'FX_QUOTATION']),
    approvedEndpoints: Object.freeze([
      {
        endpointId: 'sim-north-read',
        baseUrl: 'https://simulation.invalid/atlas/north',
        environment: 'SIMULATION',
        tlsPolicy: 'MTLS_REQUIRED',
      },
    ]),
    credentialReferences: Object.freeze([secretRef('simulation', 'atlas/north/api-key')]),
    settlementConfiguration: Object.freeze({
      settlementMode: 'INSTITUTION_LED',
      defaultSettlementLagBusinessDays: 1,
      supportedSettlementCurrencies: Object.freeze(['GBP', 'EUR', 'USD']),
    }),
    adapterBindingId: 'atlas-sim-bank-north-adapter',
    nowUtc,
  };
}

export function simBankSouthRegistration(nowUtc: string): RegisterInstitutionInput {
  return {
    institutionId: SIM_BANK_SOUTH_ID,
    legalEntityId: 'le_sim_bank_south_inc',
    displayName: 'Simulated Bank South',
    classification: 'PAYMENT_INSTITUTION',
    jurisdiction: asJurisdiction('US'),
    regulatoryStatusRefs: Object.freeze(['reg:sim:us-ptc-candidate']),
    supportedCurrencies: Object.freeze(['USD', 'MXN']),
    permittedCapabilities: Object.freeze([
      ...READ_CAPS,
      'PAYMENT_INITIATION',
      'FUNDS_RESERVATION',
      'PROGRAMMABLE_DEPOSIT',
    ]),
    approvedEndpoints: Object.freeze([
      {
        endpointId: 'sim-south-read',
        baseUrl: 'https://simulation.invalid/atlas/south',
        environment: 'SIMULATION',
        tlsPolicy: 'TLS_1_3',
      },
    ]),
    credentialReferences: Object.freeze([secretRef('simulation', 'atlas/south/api-key')]),
    settlementConfiguration: Object.freeze({
      settlementMode: 'BILATERAL_CONFIRMATION',
      defaultSettlementLagBusinessDays: 2,
      supportedSettlementCurrencies: Object.freeze(['USD', 'MXN']),
    }),
    adapterBindingId: 'atlas-sim-bank-south-adapter',
    nowUtc,
  };
}

export function simBankWestRegistration(nowUtc: string): RegisterInstitutionInput {
  return {
    institutionId: SIM_BANK_WEST_ID,
    legalEntityId: 'le_sim_bank_west_sa',
    displayName: 'Simulated Bank West',
    classification: 'BANK',
    jurisdiction: asJurisdiction('DE'),
    regulatoryStatusRefs: Object.freeze(['reg:sim:eu-bank-candidate']),
    supportedCurrencies: Object.freeze(['EUR', 'USD', 'GBP']),
    permittedCapabilities: Object.freeze([
      ...READ_CAPS,
      'PAYMENT_INITIATION',
      'FUNDS_RESERVATION',
      'PROGRAMMABLE_DEPOSIT',
      'FX_QUOTATION',
    ]),
    approvedEndpoints: Object.freeze([
      {
        endpointId: 'sim-west-core',
        baseUrl: 'https://simulation.invalid/atlas/west',
        environment: 'SIMULATION',
        tlsPolicy: 'MTLS_REQUIRED',
      },
    ]),
    credentialReferences: Object.freeze([secretRef('simulation', 'atlas/west/api-key')]),
    settlementConfiguration: Object.freeze({
      settlementMode: 'INSTITUTION_LED',
      defaultSettlementLagBusinessDays: 0,
      supportedSettlementCurrencies: Object.freeze(['EUR', 'USD', 'GBP']),
    }),
    adapterBindingId: 'atlas-sim-bank-west-adapter',
    nowUtc,
  };
}