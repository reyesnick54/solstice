import { asCurrencyCode } from '../../../../domain/src/currency.ts';
import { Money } from '../../../../money/src/money.ts';

import { freezeInstitutionalFinancialMessage } from '../canonical-message.ts';
import { SIM_US_CORRESPONDENT_PROFILE } from '../profiles/fixtures.ts';

export const SIM_PAYMENT_REQUEST = freezeInstitutionalFinancialMessage({
  messageId: 'msg_sim_pain001_001',
  institutionId: SIM_US_CORRESPONDENT_PROFILE.institutionId,
  instructionId: 'instr_sim_001',
  endToEndId: 'e2e_sim_payment_001',
  debtorReference: 'dr_ref_001',
  creditorReference: 'cr_ref_001',
  amount: Money.fromMinorUnits(125_050n, 'USD'),
  currency: asCurrencyCode('USD'),
  requestedExecutionDate: '2026-11-28',
  settlementReferences: [],
  remittanceInformation: 'Invoice 1001 — simulation only',
  regulatoryMetadata: Object.freeze({ purposeCode: 'GDDS' }),
  createdAt: '2026-11-28T10:00:00.000Z',
  isoFamily: 'pain.001',
  isoVersion: 'pain.001.001.09',
  originalPayloadSha256: null,
  lineageParentMessageId: null,
});

export const SIM_STATEMENT_ACCOUNT = 'SIM-USD-0001';