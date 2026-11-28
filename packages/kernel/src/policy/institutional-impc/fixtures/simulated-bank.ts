import { asUtcInstant } from '../../../../../domain/src/time.ts';
import { IMPC_SCHEMA_VERSION } from '../taxonomy.ts';
import type { InstitutionalPolicyManifest } from '../types.ts';

export const SIMULATED_BANK_INSTITUTION_ID = 'inst_sim_atlas_demo_bank' as const;
export const SIMULATED_BANK_POLICY_ID = 'pol_atlas_treasury_operating_v1' as const;
export const SIMULATED_BANK_FX_SOURCE_ID = 'fx.valuation.simulation.usd_eur.v1' as const;

export function simulatedBankPolicyManifest(
  policyVersion = '2026.11.28.1',
): InstitutionalPolicyManifest {
  return Object.freeze({
    schemaVersion: IMPC_SCHEMA_VERSION,
    institutionId: SIMULATED_BANK_INSTITUTION_ID,
    policyId: SIMULATED_BANK_POLICY_ID,
    policyVersion,
    effectiveFrom: asUtcInstant('2026-11-28T00:00:00.000Z'),
    effectiveUntil: asUtcInstant('2027-11-28T00:00:00.000Z'),
    applicableJurisdictions: ['US', 'DE', 'GB'],
    accountClassifications: ['DEMAND_DEPOSIT', 'OPERATING'],
    authorizedProducts: ['prod_institutional_payments'],
    authorizedFinancialActions: [
      'INITIATE_PAYMENT',
      'INTERNAL_TRANSFER',
      'CREATE_FX_QUOTE',
      'ACCEPT_FX_QUOTE',
      'EXECUTE_FX_QUOTE',
    ],
    authorizedSettlementRails: ['ACH_SIM', 'SEPA_SIM', 'INTERNAL_BOOK'],
    permittedCurrencies: ['USD', 'EUR'],
    counterpartyRestrictions: [
      {
        restrictionId: 'approved-beneficiaries-only',
        allowedBeneficiaryClasses: ['APPROVED_INSTITUTIONAL'],
        blockUnknownCounterparties: true,
      },
    ],
    transactionLimits: [
      {
        limitId: 'per-tx-usd-ceiling',
        description: 'USD per-transaction ceiling',
        currency: 'USD',
        maxMinorUnits: '5000000',
        window: 'PER_TRANSACTION',
      },
      {
        limitId: 'per-tx-eur-ceiling',
        description: 'EUR per-transaction ceiling (nominal)',
        currency: 'EUR',
        maxMinorUnits: '5000000',
        window: 'PER_TRANSACTION',
      },
    ],
    aggregateTransactionLimits: [
      {
        limitId: 'daily-usd-equivalent-ceiling',
        description: 'Daily USD-equivalent aggregate ceiling',
        equivalentCurrency: 'USD',
        maxMinorUnits: '25000000',
        window: 'DAILY',
        fxValuationSourceId: SIMULATED_BANK_FX_SOURCE_ID,
      },
    ],
    agentAuthorizationRules: [
      { qualification: 'UNQUALIFIED', capability: 'READ_ONLY', forbiddenSelfApproval: true },
      { qualification: 'QUALIFIED', capability: 'PAYMENT_PROPOSAL', forbiddenSelfApproval: true },
      { qualification: 'PROHIBITED', capability: 'NONE', forbiddenSelfApproval: true },
    ],
    requiredEvidenceStandards: ['evidence.standard.payment.v1', 'evidence.standard.beneficiary.v1'],
    approvalRequirements: [
      {
        requirementId: 'independent-approval-above-10k-usd',
        description: 'Independent human approval above USD 10,000',
        independentApprovalAboveMinorUnits: '1000000',
        currency: 'USD',
        approverClasses: ['TREASURY_OFFICER', 'PAYMENTS_SUPERVISOR'],
      },
    ],
    exceptionHandlingRules: [],
    governanceApprovalReferences: ['gov.approval.sim_atlas_demo_bank.2026-11-28'],
    forbiddenMutations: [
      'MINT_SUNREY_COIN',
      'MINT_MOONREY_COIN',
      'ALTER_PROTOCOL_ISSUANCE',
      'ALTER_CENTRAL_BANK_POLICY',
      'ALTER_DEPOSIT_LIABILITY',
      'EXECUTE_ARBITRARY_CODE',
      'NETWORK_CALL',
      'WEAKEN_KERNEL_MANDATORY',
    ],
    rejectStaleInstitutionalState: true,
    institutionalStateMaxAgeMs: 300_000,
  }) as InstitutionalPolicyManifest;
}