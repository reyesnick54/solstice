function instantAfter(left: string, right: string): boolean {
  return Date.parse(left) > Date.parse(right);
}

import { extractMaterialTerms, materialTermsCommitment } from './commitment.ts';
import { mayExecuteCapsule } from './lifecycle.ts';
import { verifyEscSignature } from './signing.ts';
import { ESC_SCHEMA_VERSION } from './constants.ts';
import type {
  EconomicSettlementCapsule,
  EscExecutionGateInput,
  EscExecutionGateResult,
  EscSigningCredential,
  EscVerificationContext,
  EscVerificationResult,
} from './types.ts';

function dependencyGraphSatisfied(capsule: EconomicSettlementCapsule, requireAll: boolean): boolean {
  if (!requireAll) {
    return true;
  }
  return capsule.settlementDependencies.nodes.every((node) => node.satisfied);
}

export function verifyEconomicSettlementCapsule(input: {
  readonly capsule: EconomicSettlementCapsule;
  readonly credential: EscSigningCredential;
  readonly context: EscVerificationContext;
}): EscVerificationResult {
  const { capsule, credential, context } = input;
  const reasons: string[] = [];
  const material = extractMaterialTerms(capsule);
  const commitmentIntact = materialTermsCommitment(material) === capsule.materialTermsCommitment;
  if (!commitmentIntact) {
    reasons.push('MATERIAL_TERMS_COMMITMENT_MISMATCH');
  }
  const signatureValid = verifyEscSignature(capsule, credential);
  if (!signatureValid) {
    reasons.push('PRINCIPAL_SIGNATURE_INVALID');
  }
  if (capsule.schemaVersion !== ESC_SCHEMA_VERSION) {
    reasons.push('SCHEMA_VERSION_UNSUPPORTED');
  }
  const nonceOwner = context.nonceOwners?.get(capsule.replay.nonce);
  const nonceUnique = nonceOwner === undefined || nonceOwner === capsule.capsuleId;
  if (!nonceUnique) {
    reasons.push('NONCE_REPLAY');
  }
  const notExpired =
    !instantAfter(context.nowUtc, capsule.capsuleExpiresAt) && !instantAfter(context.nowUtc, capsule.replay.expiresAt);
  if (!notExpired) {
    reasons.push('CAPSULE_EXPIRED');
  }
  const quoteValid =
    context.requireQuote !== true ||
    (capsule.executableQuoteRef !== null &&
      capsule.quoteExpiresAt !== null &&
      !instantAfter(context.nowUtc, capsule.quoteExpiresAt));
  if (!quoteValid) {
    reasons.push('QUOTE_INVALID_OR_EXPIRED');
  }
  const reservationValid =
    context.requireReservation !== true || capsule.liquidityReservationRefs.length > 0;
  if (!reservationValid) {
    reasons.push('RESERVATION_MISSING');
  }
  const authorizationBindingIntact =
    context.requireExecutionAuthorization !== true ||
    (capsule.executionAuthorizationRef !== null && capsule.authorizationBindingDigest !== null);
  if (!authorizationBindingIntact) {
    reasons.push('EXECUTION_AUTHORIZATION_BINDING_MISSING');
  }
  const dependenciesSatisfied = dependencyGraphSatisfied(capsule, true);
  if (!dependenciesSatisfied) {
    reasons.push('SETTLEMENT_DEPENDENCY_UNSATISFIED');
  }
  const tenantBound = capsule.tenantId === context.tenantId;
  if (!tenantBound) {
    reasons.push('CROSS_TENANT_CAPSULE');
  }
  const replayed = context.executedCapsuleIds?.has(capsule.capsuleId) === true;
  if (replayed) {
    reasons.push('DUPLICATE_EXECUTION');
  }
  if (context.revokedCapsuleIds?.has(capsule.capsuleId)) {
    reasons.push('CAPSULE_REVOKED');
  }
  const idemOwner = context.idempotencyOwners?.get(capsule.idempotencyKey);
  if (idemOwner !== undefined && idemOwner !== capsule.capsuleId) {
    reasons.push('IDEMPOTENCY_KEY_REPLAY');
  }
  if (
    context.expectedSettlementRouteRef !== undefined &&
    context.expectedSettlementRouteRef !== capsule.settlementRouteRef
  ) {
    reasons.push('SETTLEMENT_ROUTE_SUBSTITUTION');
  }
  if (capsule.invalidatedAt !== null) {
    reasons.push('AUTHORIZATION_INVALIDATED');
  }
  return Object.freeze({
    valid: reasons.length === 0,
    reasons: Object.freeze(reasons),
    commitmentIntact,
    signatureValid,
    nonceUnique: nonceUnique ?? true,
    notExpired,
    quoteValid,
    reservationValid,
    dependenciesSatisfied,
    authorizationBindingIntact,
    tenantBound,
    notReplayed: !replayed,
  });
}

export function assertCapsuleReadyForExecution(
  capsule: EconomicSettlementCapsule,
  verification: EscVerificationResult,
): void {
  if (!verification.valid) {
    throw new Error(`capsule verification failed: ${verification.reasons.join(',')}`);
  }
  if (!mayExecuteCapsule(capsule.lifecycleStatus)) {
    throw new Error(`capsule lifecycle status ${capsule.lifecycleStatus} is not executable`);
  }
}

/**
 * A valid capsule does not grant Execution Authority — callers must pass an independent authority digest.
 */
export function evaluateCapsuleExecutionGate(input: EscExecutionGateInput): EscExecutionGateResult {
  const reasons: string[] = [];
  if (input.capsule.executionAuthorizationRef === null) {
    reasons.push('NO_EXECUTION_AUTHORIZATION_REF');
  }
  if (input.capsule.authorizationBindingDigest === null) {
    reasons.push('NO_AUTHORIZATION_BINDING');
  }
  if (input.authorityExpiresAt !== '' && instantAfter(input.capsule.createdAt, input.authorityExpiresAt)) {
    reasons.push('AUTHORITY_EXPIRED_BEFORE_CAPSULE');
  }
  if (reasons.length === 0 && input.executionAuthorityDigest.length < 8) {
    reasons.push('AUTHORITY_DIGEST_INVALID');
  }
  return Object.freeze({
    permitted: reasons.length === 0,
    reasons: Object.freeze(reasons),
  });
}