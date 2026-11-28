import type { UtcInstant } from '../../../../domain/src/time.ts';
import { hashCanonical } from '../hash.ts';
import type { PolicyPredicate } from '../predicates.ts';
import type {
  CompiledInstitutionalPolicy,
  CompiledInstitutionalRule,
  InstitutionalPolicyManifest,
} from './types.ts';

function actionAllowedPredicate(actions: readonly string[]): PolicyPredicate {
  return Object.freeze({
    op: 'in',
    fact: 'actionType',
    values: [...actions],
  });
}

function currencyPermittedPredicate(currencies: readonly string[]): PolicyPredicate {
  return Object.freeze({
    op: 'in',
    fact: 'amount.currency',
    values: [...currencies],
  });
}

export function compileInstitutionalPolicy(
  manifest: InstitutionalPolicyManifest,
  compiledAt: UtcInstant,
): CompiledInstitutionalPolicy {
  const rules: CompiledInstitutionalRule[] = [];

  rules.push({
    ruleId: `${manifest.policyId}:authorized-actions`,
    policyVersion: manifest.policyVersion,
    predicate: {
      op: 'not',
      predicate: actionAllowedPredicate(manifest.authorizedFinancialActions),
    },
    effect: 'BLOCK',
    reasonCode: 'IMPC_UNSUPPORTED_ACTION',
    restrictOnly: true,
  });

  rules.push({
    ruleId: `${manifest.policyId}:permitted-currencies`,
    policyVersion: manifest.policyVersion,
    predicate: {
      op: 'not',
      predicate: currencyPermittedPredicate(manifest.permittedCurrencies),
    },
    effect: 'BLOCK',
    reasonCode: 'IMPC_CURRENCY_NOT_PERMITTED',
    restrictOnly: true,
  });

  for (const exc of manifest.exceptionHandlingRules) {
    rules.push({
      ruleId: exc.ruleId,
      policyVersion: manifest.policyVersion,
      predicate: exc.predicate,
      effect: exc.effect,
      reasonCode: exc.reasonCode,
      restrictOnly: true,
    });
  }

  const structuralPredicates: PolicyPredicate[] = [
    actionAllowedPredicate(manifest.authorizedFinancialActions),
    currencyPermittedPredicate(manifest.permittedCurrencies),
  ];

  const contentHash = hashCanonical({ manifest, rules });

  return Object.freeze({
    institutionId: manifest.institutionId,
    policyId: manifest.policyId,
    policyVersion: manifest.policyVersion,
    manifest,
    contentHash,
    compiledAt,
    rules: Object.freeze(rules),
    structuralPredicates: Object.freeze(structuralPredicates),
  });
}

export function compilationFingerprint(a: CompiledInstitutionalPolicy, b: CompiledInstitutionalPolicy): boolean {
  return a.contentHash === b.contentHash;
}