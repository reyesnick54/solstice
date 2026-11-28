import { asCurrencyCode } from '../../../../domain/src/currency.ts';

import { ISO20022_MESSAGE_FAMILIES } from '../iso20022/families.ts';
import { SUPPORTED_VERSIONS_BY_FAMILY } from '../iso20022/versions.ts';
import { freezeInstitutionProfile } from './institution-profile.ts';

function preferredVersionsFor(families: readonly (typeof ISO20022_MESSAGE_FAMILIES)[number][]) {
  const out: Record<string, string> = {};
  for (const family of families) {
    const versions = SUPPORTED_VERSIONS_BY_FAMILY[family];
    if (versions[0]) {
      out[family] = versions[0];
    }
  }
  return out;
}

export const SIM_US_CORRESPONDENT_PROFILE = freezeInstitutionProfile({
  institutionId: 'inst_sim_us_correspondent',
  displayName: 'Simulated US Correspondent Bank',
  allowedCurrencies: [asCurrencyCode('USD'), asCurrencyCode('EUR')],
  supportedFamilies: [...ISO20022_MESSAGE_FAMILIES],
  preferredVersions: preferredVersionsFor([...ISO20022_MESSAGE_FAMILIES]),
  requiresAmount: true,
  requiresEndToEndId: true,
  mandatoryFields: ['remittanceInformation'],
  settlementInstructionNotes: 'Same-day ACH and Fedwire simulation only',
});

export const SIM_EU_SEPA_PROFILE = freezeInstitutionProfile({
  institutionId: 'inst_sim_eu_sepa',
  displayName: 'Simulated EU SEPA Institution',
  allowedCurrencies: [asCurrencyCode('EUR')],
  supportedFamilies: ['pain.001', 'pain.002', 'pacs.008', 'pacs.002', 'pacs.004', 'camt.052', 'camt.053', 'camt.054'],
  preferredVersions: preferredVersionsFor([
    'pain.001',
    'pain.002',
    'pacs.008',
    'pacs.002',
    'pacs.004',
    'camt.052',
    'camt.053',
    'camt.054',
  ]),
  requiresAmount: true,
  requiresEndToEndId: true,
  mandatoryFields: [],
  settlementInstructionNotes: 'SEPA CT simulation profile',
});

export const INSTITUTION_PROFILE_FIXTURES = Object.freeze({
  SIM_US_CORRESPONDENT: SIM_US_CORRESPONDENT_PROFILE,
  SIM_EU_SEPA: SIM_EU_SEPA_PROFILE,
});