import { currencyRecord } from '../../../../domain/src/currency.ts';
import { compareUtc } from '../version.ts';
import { FORBIDDEN_IMPC_MUTATIONS, IMPC_SCHEMA_VERSION, type ImpcReasonCode } from './taxonomy.ts';
import type { InstitutionalPolicyManifest, InstitutionalPolicyValidationResult } from './types.ts';

function fail(codes: ImpcReasonCode[], details: string[]): InstitutionalPolicyValidationResult {
  return Object.freeze({
    ok: false,
    reasonCodes: codes,
    details,
  });
}

export function validateInstitutionalPolicyManifest(manifest: InstitutionalPolicyManifest): InstitutionalPolicyValidationResult {
  const reasonCodes: ImpcReasonCode[] = [];
  const details: string[] = [];

  if (manifest.schemaVersion !== IMPC_SCHEMA_VERSION) {
    reasonCodes.push('IMPC_SCHEMA_INVALID');
    details.push(`schemaVersion must be ${IMPC_SCHEMA_VERSION}`);
  }

  if (!manifest.institutionId || !manifest.policyId || !manifest.policyVersion) {
    reasonCodes.push('IMPC_SCHEMA_INVALID');
    details.push('institutionId, policyId, and policyVersion are required');
  }

  if (manifest.effectiveUntil && compareUtc(manifest.effectiveUntil, manifest.effectiveFrom) <= 0) {
    reasonCodes.push('IMPC_INVALID_THRESHOLD');
    details.push('effectiveUntil must be after effectiveFrom');
  }

  if (manifest.governanceApprovalReferences.length === 0) {
    reasonCodes.push('IMPC_MISSING_APPROVAL_REF');
    details.push('governanceApprovalReferences must not be empty');
  }

  for (const currency of manifest.permittedCurrencies) {
    if (!currencyRecord(currency)) {
      reasonCodes.push('IMPC_CURRENCY_MISMATCH');
      details.push(`unsupported currency ${currency}`);
    }
  }

  const actionSet = new Set<string>();
  for (const action of manifest.authorizedFinancialActions) {
    if (actionSet.has(action)) {
      reasonCodes.push('IMPC_CONFLICTING_RULE');
      details.push(`duplicate authorized action ${action}`);
    }
    actionSet.add(action);
    if (action.startsWith('MINT_') || action.includes('MONETARY_SUPPLY')) {
      reasonCodes.push('IMPC_UNAUTHORIZED_CAPABILITY');
      details.push(`unsupported monetary action ${action}`);
    }
  }

  for (const mutation of manifest.forbiddenMutations) {
    if (!(FORBIDDEN_IMPC_MUTATIONS as readonly string[]).includes(mutation)) {
      reasonCodes.push('IMPC_UNSUPPORTED_ACTION');
      details.push(`unknown forbidden mutation ${mutation}`);
    }
  }

  for (const limit of manifest.transactionLimits) {
    try {
      const value = BigInt(limit.maxMinorUnits);
      if (value < 0n) {
        reasonCodes.push('IMPC_INVALID_THRESHOLD');
        details.push(`${limit.limitId} maxMinorUnits must be non-negative`);
      }
    } catch {
      reasonCodes.push('IMPC_INVALID_THRESHOLD');
      details.push(`${limit.limitId} maxMinorUnits must be an integer string`);
    }
    if (!manifest.permittedCurrencies.includes(limit.currency)) {
      reasonCodes.push('IMPC_CURRENCY_MISMATCH');
      details.push(`${limit.limitId} currency not in permittedCurrencies`);
    }
  }

  for (const agg of manifest.aggregateTransactionLimits) {
    try {
      const value = BigInt(agg.maxMinorUnits);
      if (value < 0n) {
        reasonCodes.push('IMPC_INVALID_THRESHOLD');
        details.push(`${agg.limitId} aggregate maxMinorUnits must be non-negative`);
      }
    } catch {
      reasonCodes.push('IMPC_INVALID_THRESHOLD');
      details.push(`${agg.limitId} aggregate maxMinorUnits must be an integer string`);
    }
    if (!agg.fxValuationSourceId) {
      reasonCodes.push('IMPC_MISSING_APPROVAL_REF');
      details.push(`${agg.limitId} requires fxValuationSourceId`);
    }
  }

  const jurisdictions = new Set(manifest.applicableJurisdictions);
  if (jurisdictions.size !== manifest.applicableJurisdictions.length) {
    reasonCodes.push('IMPC_JURISDICTION_INCOMPATIBLE');
    details.push('duplicate applicableJurisdictions');
  }

  if (manifest.applicableJurisdictions.length === 0) {
    reasonCodes.push('IMPC_JURISDICTION_INCOMPATIBLE');
    details.push('at least one jurisdiction is required');
  }

  for (const rule of manifest.agentAuthorizationRules) {
    if (rule.forbiddenSelfApproval !== true) {
      reasonCodes.push('IMPC_WEAKENS_MANDATORY_CONTROL');
      details.push('agent rules must set forbiddenSelfApproval: true');
    }
  }

  if (manifest.rejectStaleInstitutionalState && manifest.institutionalStateMaxAgeMs <= 0) {
    reasonCodes.push('IMPC_INVALID_THRESHOLD');
    details.push('institutionalStateMaxAgeMs must be positive when stale rejection is enabled');
  }

  const railSet = new Set(manifest.authorizedSettlementRails);
  if (railSet.size !== manifest.authorizedSettlementRails.length) {
    reasonCodes.push('IMPC_CONFLICTING_RULE');
    details.push('duplicate authorizedSettlementRails');
  }

  if (reasonCodes.length > 0) {
    return fail(reasonCodes, details);
  }
  return Object.freeze({ ok: true });
}

export function assertCannotWeakenMandatory(
  institutionalAllows: boolean,
  mandatoryDecision: import('../../../../permissions/src/decision.ts').DecisionStatus,
): InstitutionalPolicyValidationResult {
  if (institutionalAllows && mandatoryDecision !== 'ALLOW') {
    return fail(
      ['IMPC_WEAKENS_MANDATORY_CONTROL', 'IMPC_MANDATORY_LAYER_BLOCK'],
      ['institutional policy cannot grant permission prohibited by a higher mandatory control'],
    );
  }
  return Object.freeze({ ok: true });
}