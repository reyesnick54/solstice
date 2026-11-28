/**
 * ATLAS Bank-Issued Programmable Deposit Gateway.
 *
 * Represents institution-authorized deposit claims only. Does not mint native
 * assets, manufacture bank deposits, or post canonical ledger journals.
 */

import { createHash } from 'node:crypto';

import type { Clock } from '../../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../../evidence/src/vault.ts';
import type { ExecutionAuthority, VerifiedExecutionAuthority } from '../../../../permissions/src/execution-authority.ts';
import type { AuthorityIssuer } from '../../../../permissions/src/execution-authority.ts';
import type { InstitutionalRegistry } from '../registry.ts';
import { verifyProgrammableDepositAuthority } from './authority.ts';
import { scheduleConditionalPayment, createEscrowReservation } from './conditional-payments.ts';
import { ConservationRegistry } from './conservation.ts';
import {
  PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS,
  PROGRAMMABLE_DEPOSIT_CLASSIFICATION,
  PROGRAMMABLE_DEPOSIT_LIVE_ENABLED,
  PROGRAMMABLE_DEPOSIT_PRODUCTION_ACTIVE,
  PROGRAMMABLE_DEPOSIT_SCHEMA_VERSION,
} from './constants.ts';
import { sealProgrammableDepositEvidence } from './evidence.ts';
import { refuseProgrammableDepositExchangeListing } from './exchange-guard.ts';
import { resolveQualifiedIssuer } from './issuer.ts';
import { reconcileInstitutionalClaims } from './reconciliation.ts';
import { commitPermissionedClaimRepresentation } from './sandbox-commitment.ts';
import { issueSettlementCertificate } from './settlement-certificate.ts';
import { ProgrammableDepositClaimStore } from './store.ts';
import type {
  InstitutionalDepositClaim,
  LiabilityFundingEvidence,
  ProgrammableDepositResult,
  ReconciliationOutcome,
  SettlementCertificateRecord,
} from './types.ts';
import { pdcErr, pdcOk } from './types.ts';

export type ProgrammableDepositGatewayOptions = {
  readonly registry: InstitutionalRegistry;
  readonly clock: Clock;
  readonly vault?: EvidenceVault;
  readonly authorityIssuer?: AuthorityIssuer;
  readonly store?: ProgrammableDepositClaimStore;
  readonly conservation?: ConservationRegistry;
};

export type IssueClaimInput = {
  readonly institutionId: string;
  readonly underlyingLiabilityRef: string;
  readonly currency: string;
  readonly nominalAmountMinorUnits: bigint;
  readonly authorizedHolderId: string;
  readonly issuanceAuthorizationRef: string;
  readonly policyVersion: string;
  readonly accountId: string;
  readonly fundingEvidence: LiabilityFundingEvidence;
  readonly complianceApproved: boolean;
  readonly executionAuthority: ExecutionAuthority;
  readonly intentId: string;
  readonly idempotencyKey: string;
  readonly correlationId: string;
};

export class ProgrammableDepositGateway {
  readonly #registry: InstitutionalRegistry;
  readonly #clock: Clock;
  readonly #vault: EvidenceVault | undefined;
  readonly #authorityIssuer: AuthorityIssuer | undefined;
  readonly #store: ProgrammableDepositClaimStore;
  readonly #conservation: ConservationRegistry;
  readonly liveEnabled = PROGRAMMABLE_DEPOSIT_LIVE_ENABLED;
  readonly productionActive = PROGRAMMABLE_DEPOSIT_PRODUCTION_ACTIVE;
  readonly canMintNativeAssets = false as const;
  readonly canPostCanonicalLedger = false as const;

  constructor(options: ProgrammableDepositGatewayOptions) {
    this.#registry = options.registry;
    this.#clock = options.clock;
    this.#vault = options.vault;
    this.#authorityIssuer = options.authorityIssuer;
    this.#store = options.store ?? new ProgrammableDepositClaimStore();
    this.#conservation = options.conservation ?? new ConservationRegistry();
  }

  store(): ProgrammableDepositClaimStore {
    return this.#store;
  }

  conservation(): ConservationRegistry {
    return this.#conservation;
  }

  registerAuthorizedLiability(input: {
    readonly institutionId: string;
    readonly currency: string;
    readonly underlyingLiabilityRef: string;
    readonly authorizedClaimableMinorUnits: bigint;
  }): void {
    this.#conservation.registerLiability(input);
  }

  async requestIssuance(input: IssueClaimInput): Promise<ProgrammableDepositResult<InstitutionalDepositClaim>> {
    if (this.liveEnabled) {
      return pdcErr('PDC_SIMULATION_ONLY', 'live programmable deposit issuance is forbidden', input.correlationId);
    }
    const existing = this.#store.claimForIdempotency(input.idempotencyKey);
    if (existing) {
      return pdcOk(existing, input.correlationId);
    }
    const duplicateIssuance = this.#conservation.liabilityClaimed(input.underlyingLiabilityRef, input.institutionId);
    if (duplicateIssuance) {
      return pdcErr('PDC_DUPLICATE_ISSUANCE_REQUEST', 'issuance request duplicates existing liability claim', input.correlationId);
    }
    const issuer = resolveQualifiedIssuer(this.#registry, input.institutionId, input.correlationId);
    if (!issuer.ok) {
      return issuer;
    }
    if (!issuer.value.supportedCurrencies.includes(input.currency)) {
      return pdcErr('PDC_CURRENCY_UNSUPPORTED', 'currency is not supported by issuer', input.correlationId);
    }
    if (!input.complianceApproved) {
      return pdcErr('PDC_COMPLIANCE_DENIED', 'compliance approval required', input.correlationId);
    }
    if (input.fundingEvidence.liabilityRef !== input.underlyingLiabilityRef) {
      return pdcErr('PDC_CONFLICTING_LIABILITY_EVIDENCE', 'funding evidence does not match liability reference', input.correlationId);
    }
    if (input.fundingEvidence.verifiedBalanceMinorUnits < input.nominalAmountMinorUnits) {
      return pdcErr('PDC_FUNDING_NOT_VERIFIED', 'verified funding is insufficient for claim nominal amount', input.correlationId);
    }
    if (
      input.policyVersion !== issuer.value.policyVersion &&
      !input.policyVersion.startsWith('atlas.pdc.policy.')
    ) {
      return pdcErr('PDC_POLICY_VERSION_MISMATCH', 'institutional policy version mismatch', input.correlationId);
    }
    const conservation = this.#conservation.assertCanIssue({
      institutionId: input.institutionId,
      underlyingLiabilityRef: input.underlyingLiabilityRef,
      amountMinorUnits: input.nominalAmountMinorUnits,
    });
    if (!conservation.ok) {
      return pdcErr(conservation.code, 'liability conservation check failed', input.correlationId);
    }
    const authority = this.#verifyAuthority(input.executionAuthority, input.accountId, input.intentId, PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS.ISSUE_CLAIM);
    if (!authority.ok) {
      return pdcErr(authority.error.code, authority.error.message, input.correlationId);
    }
    const now = this.#clock.now();
    const claimId = claimIdFrom(input);
    const evidenceReference = this.#seal('ISSUANCE_REQUESTED', input.institutionId, claimId, input.correlationId, {
      underlyingLiabilityRef: input.underlyingLiabilityRef,
      nominal: input.nominalAmountMinorUnits.toString(),
    });
    const draft: InstitutionalDepositClaim = Object.freeze({
      claimId,
      schemaVersion: PROGRAMMABLE_DEPOSIT_SCHEMA_VERSION,
      classification: PROGRAMMABLE_DEPOSIT_CLASSIFICATION,
      issuingInstitutionId: input.institutionId,
      issuingLegalEntityId: issuer.value.legalEntityId,
      currency: input.currency,
      nominalAmountMinorUnits: input.nominalAmountMinorUnits,
      outstandingAmountMinorUnits: input.nominalAmountMinorUnits,
      authorizedHolderId: input.authorizedHolderId,
      underlyingLiabilityRef: input.underlyingLiabilityRef,
      issuanceAuthorizationRef: input.issuanceAuthorizationRef,
      transferRestrictions: defaultTransferRestrictions(issuer.value.jurisdiction),
      redemptionConditions: defaultRedemptionConditions(),
      jurisdiction: issuer.value.jurisdiction,
      policyVersion: input.policyVersion,
      evidenceReference,
      chainCommitmentRef: null,
      lifecycleStatus: 'ISSUANCE_AUTHORIZED',
      conditionalPayments: Object.freeze([]),
      escrowReservations: Object.freeze([]),
      createdAtUtc: now,
      updatedAtUtc: now,
      revision: 1,
    });
    this.#store.put(draft, input.idempotencyKey);
    return this.#finalizeIssuance(draft, authority.value, input.correlationId);
  }

  async authorizeAndIssue(
    claimId: string,
    executionAuthority: ExecutionAuthority,
    accountId: string,
    intentId: string,
    correlationId: string,
  ): Promise<ProgrammableDepositResult<InstitutionalDepositClaim>> {
    const claim = this.#store.get(claimId);
    if (!claim) {
      return pdcErr('PDC_CLAIM_NOT_FOUND', 'claim not found', correlationId);
    }
    if (claim.lifecycleStatus !== 'ISSUANCE_AUTHORIZED' && claim.lifecycleStatus !== 'FUNDING_VERIFIED') {
      return pdcErr('PDC_LIFECYCLE_INVALID', 'claim is not ready for issuance', correlationId);
    }
    const authority = this.#verifyAuthority(executionAuthority, accountId, intentId, PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS.ISSUE_CLAIM);
    if (!authority.ok) {
      return pdcErr(authority.error.code, authority.error.message, correlationId);
    }
    return this.#finalizeIssuance(claim, authority.value, correlationId);
  }

  #finalizeIssuance(
    claim: InstitutionalDepositClaim,
    _authority: VerifiedExecutionAuthority,
    correlationId: string,
  ): ProgrammableDepositResult<InstitutionalDepositClaim> {
    const conservation = this.#conservation.assertCanIssue({
      institutionId: claim.issuingInstitutionId,
      underlyingLiabilityRef: claim.underlyingLiabilityRef,
      amountMinorUnits: claim.nominalAmountMinorUnits,
    });
    if (!conservation.ok) {
      return pdcErr(conservation.code, 'duplicate liability representation', correlationId);
    }
    const now = this.#clock.now();
    const fundingEvidenceId = this.#seal('FUNDING_VERIFIED', claim.issuingInstitutionId, claim.claimId, correlationId, {
      liabilityRef: claim.underlyingLiabilityRef,
    });
    const commitment = commitPermissionedClaimRepresentation(claim);
    const issued: InstitutionalDepositClaim = Object.freeze({
      ...claim,
      lifecycleStatus: 'ISSUED',
      evidenceReference: fundingEvidenceId,
      chainCommitmentRef: commitment.commitmentId,
      updatedAtUtc: now,
      revision: claim.revision + 1,
    });
    this.#conservation.bindClaimToLiability(issued);
    this.#store.put(issued);
  const listing = refuseProgrammableDepositExchangeListing(issued);
    if (listing.listable) {
      return pdcErr('PDC_EXCHANGE_LISTING_FORBIDDEN', 'institutional claims cannot be exchange listed', correlationId);
    }
    this.#seal('ISSUED', issued.issuingInstitutionId, issued.claimId, correlationId, {
      outstanding: issued.outstandingAmountMinorUnits.toString(),
      exchangeListingDenied: listing.reasonCodes,
    });
    return pdcOk(issued, correlationId);
  }

  transferClaim(input: {
    readonly claimId: string;
    readonly toHolderId: string;
    readonly amountMinorUnits: bigint;
    readonly executionAuthority: ExecutionAuthority;
    readonly accountId: string;
    readonly intentId: string;
    readonly correlationId: string;
  }): ProgrammableDepositResult<InstitutionalDepositClaim> {
    const claim = this.#store.get(input.claimId);
    if (!claim) {
      return pdcErr('PDC_CLAIM_NOT_FOUND', 'claim not found', input.correlationId);
    }
    if (!claim.transferRestrictions.transferable) {
      return pdcErr('PDC_TRANSFER_RESTRICTED', 'claim is not transferable', input.correlationId);
    }
    if (claim.lifecycleStatus !== 'ISSUED' && claim.lifecycleStatus !== 'TRANSFERRED') {
      return pdcErr('PDC_LIFECYCLE_INVALID', 'claim is not in transferable status', input.correlationId);
    }
    if (input.amountMinorUnits > claim.outstandingAmountMinorUnits) {
      return pdcErr('PDC_INSUFFICIENT_OUTSTANDING', 'transfer exceeds outstanding claim', input.correlationId);
    }
    const authority = this.#verifyAuthority(
      input.executionAuthority,
      input.accountId,
      input.intentId,
      PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS.TRANSFER_CLAIM,
    );
    if (!authority.ok) {
      return pdcErr(authority.error.code, authority.error.message, input.correlationId);
    }
    const now = this.#clock.now();
    const nextOutstanding = claim.outstandingAmountMinorUnits - input.amountMinorUnits;
    if (!claim.transferRestrictions.partialTransferAllowed && input.amountMinorUnits !== claim.outstandingAmountMinorUnits) {
      return pdcErr('PDC_TRANSFER_RESTRICTED', 'partial transfer is not permitted', input.correlationId);
    }
    const fullTransfer = nextOutstanding === 0n;
    const sourceClaim: InstitutionalDepositClaim = Object.freeze({
      ...claim,
      outstandingAmountMinorUnits: nextOutstanding,
      lifecycleStatus: fullTransfer ? 'TRANSFERRED' : 'ISSUED',
      updatedAtUtc: now,
      revision: claim.revision + 1,
    });
    this.#store.put(sourceClaim);
    if (!fullTransfer) {
      const derivedId = `${claim.claimId}:xfer:${input.amountMinorUnits.toString()}`;
      const derived: InstitutionalDepositClaim = Object.freeze({
        ...claim,
        claimId: derivedId,
        authorizedHolderId: input.toHolderId,
        nominalAmountMinorUnits: input.amountMinorUnits,
        outstandingAmountMinorUnits: input.amountMinorUnits,
        lifecycleStatus: 'ISSUED',
        underlyingLiabilityRef: `${claim.underlyingLiabilityRef}#portion`,
        createdAtUtc: now,
        updatedAtUtc: now,
        revision: 1,
        conditionalPayments: Object.freeze([]),
        escrowReservations: Object.freeze([]),
        chainCommitmentRef: commitPermissionedClaimRepresentation({
          ...claim,
          claimId: derivedId,
          authorizedHolderId: input.toHolderId,
          nominalAmountMinorUnits: input.amountMinorUnits,
          outstandingAmountMinorUnits: input.amountMinorUnits,
        }).commitmentId,
      });
      this.#store.put(derived);
    } else {
      const transferred: InstitutionalDepositClaim = Object.freeze({
        ...sourceClaim,
        authorizedHolderId: input.toHolderId,
      });
      this.#store.put(transferred);
    }
    const transferred = this.#store.get(fullTransfer ? claim.claimId : `${claim.claimId}:xfer:${input.amountMinorUnits.toString()}`)!;
    this.#seal('TRANSFERRED', transferred.issuingInstitutionId, transferred.claimId, input.correlationId, {
      toHolderId: input.toHolderId,
      amount: input.amountMinorUnits.toString(),
    });
    return pdcOk(transferred, input.correlationId);
  }

  requestRedemption(input: {
    readonly claimId: string;
    readonly amountMinorUnits: bigint;
    readonly correlationId: string;
  }): ProgrammableDepositResult<InstitutionalDepositClaim> {
    const claim = this.#store.get(input.claimId);
    if (!claim) {
      return pdcErr('PDC_CLAIM_NOT_FOUND', 'claim not found', input.correlationId);
    }
    if (input.amountMinorUnits > claim.outstandingAmountMinorUnits) {
      return pdcErr('PDC_INSUFFICIENT_OUTSTANDING', 'redemption exceeds outstanding claim', input.correlationId);
    }
    const now = this.#clock.now();
    const pending: InstitutionalDepositClaim = Object.freeze({
      ...claim,
      lifecycleStatus: 'REDEMPTION_REQUESTED',
      updatedAtUtc: now,
      revision: claim.revision + 1,
    });
    this.#store.put(pending);
    this.#seal('REDEMPTION_REQUESTED', pending.issuingInstitutionId, pending.claimId, input.correlationId, {
      amount: input.amountMinorUnits.toString(),
    });
    return pdcOk(pending, input.correlationId);
  }

  confirmIssuerRedemption(input: {
    readonly claimId: string;
    readonly amountMinorUnits: bigint;
    readonly executionAuthority: ExecutionAuthority;
    readonly accountId: string;
    readonly intentId: string;
    readonly correlationId: string;
  }): ProgrammableDepositResult<{ readonly claim: InstitutionalDepositClaim; readonly certificate: SettlementCertificateRecord }> {
    const claim = this.#store.get(input.claimId);
    if (!claim) {
      return pdcErr('PDC_CLAIM_NOT_FOUND', 'claim not found', input.correlationId);
    }
    if (claim.lifecycleStatus !== 'REDEMPTION_REQUESTED' && claim.lifecycleStatus !== 'REDEMPTION_PENDING') {
      return pdcErr('PDC_LIFECYCLE_INVALID', 'redemption is not active', input.correlationId);
    }
    const authority = this.#verifyAuthority(
      input.executionAuthority,
      input.accountId,
      input.intentId,
      PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS.REDEEM_CLAIM,
    );
    if (!authority.ok) {
      return pdcErr(authority.error.code, authority.error.message, input.correlationId);
    }
    const now = this.#clock.now();
    const remaining = claim.outstandingAmountMinorUnits - input.amountMinorUnits;
    const redeemed: InstitutionalDepositClaim = Object.freeze({
      ...claim,
      outstandingAmountMinorUnits: remaining,
      lifecycleStatus: remaining === 0n ? 'REDEEMED' : 'ISSUED',
      updatedAtUtc: now,
      revision: claim.revision + 1,
    });
    if (!claim.underlyingLiabilityRef.includes('#portion')) {
      this.#conservation.adjustOutstanding(claim, -input.amountMinorUnits);
    }
    this.#store.put(redeemed);
    const evidenceVaultRef = this.#seal('REDEEMED', redeemed.issuingInstitutionId, redeemed.claimId, input.correlationId, {
      amount: input.amountMinorUnits.toString(),
      remaining: remaining.toString(),
    });
    const certificate = issueSettlementCertificate({
      claimId: redeemed.claimId,
      institutionId: redeemed.issuingInstitutionId,
      operation: 'REDEEM',
      evidenceVaultRef,
      issuedAtUtc: now,
      detail: { amountMinorUnits: input.amountMinorUnits.toString() },
    });
    return pdcOk({ claim: redeemed, certificate }, input.correlationId);
  }

  scheduleConditionalPaymentForClaim(
    input: Parameters<typeof scheduleConditionalPayment>[0],
  ): ProgrammableDepositResult<InstitutionalDepositClaim> {
    const scheduled = scheduleConditionalPayment(input);
    if (!scheduled.ok) {
      return scheduled;
    }
    const claim = input.claim;
    const now = this.#clock.now();
    const updated: InstitutionalDepositClaim = Object.freeze({
      ...claim,
      conditionalPayments: Object.freeze([...claim.conditionalPayments, scheduled.value]),
      updatedAtUtc: now,
      revision: claim.revision + 1,
    });
    this.#store.put(updated);
    this.#seal('CONDITIONAL_PAYMENT_SCHEDULED', updated.issuingInstitutionId, updated.claimId, input.correlationId, {
      scheduleId: scheduled.value.scheduleId,
    });
    return pdcOk(updated, input.correlationId);
  }

  reserveEscrow(input: Parameters<typeof createEscrowReservation>[0]): ProgrammableDepositResult<InstitutionalDepositClaim> {
    const reservation = createEscrowReservation(input);
    if (!reservation.ok) {
      return reservation;
    }
    const claim = input.claim;
    const now = this.#clock.now();
    const updated: InstitutionalDepositClaim = Object.freeze({
      ...claim,
      escrowReservations: Object.freeze([...claim.escrowReservations, reservation.value]),
      updatedAtUtc: now,
      revision: claim.revision + 1,
    });
    this.#store.put(updated);
    return pdcOk(updated, input.correlationId);
  }

  reconcile(input: {
    readonly institutionId: string;
    readonly currency: string;
    readonly authoritativeOutstandingMinorUnits: bigint;
    readonly correlationId: string;
  }): ProgrammableDepositResult<ReconciliationOutcome> {
    return reconcileInstitutionalClaims({
      institutionId: input.institutionId,
      currency: input.currency,
      asOfUtc: this.#clock.now(),
      authoritativeOutstandingMinorUnits: input.authoritativeOutstandingMinorUnits,
      claims: this.#store.listByInstitution(input.institutionId),
      correlationId: input.correlationId,
    });
  }

  rejectDuplicateIssuance(input: {
    readonly institutionId: string;
    readonly underlyingLiabilityRef: string;
    readonly correlationId: string;
  }): ProgrammableDepositResult<never> {
    const existing = this.#conservation.liabilityClaimed(input.underlyingLiabilityRef, input.institutionId);
    if (existing) {
      return pdcErr('PDC_LIABILITY_DUPLICATE', 'underlying liability already represented by a claim', input.correlationId);
    }
    return pdcErr('PDC_CLAIM_NOT_FOUND', 'no claim bound to liability (expected duplicate on second issue)', input.correlationId);
  }

  #verifyAuthority(
    authority: ExecutionAuthority,
    accountId: string,
    intentId: string,
    actionType: (typeof PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS)[keyof typeof PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS],
  ): ReturnType<typeof verifyProgrammableDepositAuthority> {
    if (!this.#authorityIssuer) {
      return {
        ok: false,
        error: {
          code: 'PDC_EXECUTION_AUTHORITY_MISSING',
          message: 'authority issuer is not configured',
        },
      };
    }
    return verifyProgrammableDepositAuthority({
      authority,
      issuer: this.#authorityIssuer,
      clock: this.#clock,
      scope: { actionType, accountId, intentId },
    });
  }

  #seal(operation: string, institutionId: string, claimId: string, correlationId: string, payload: Record<string, unknown>): string {
    if (!this.#vault) {
      return `sim-evidence:${operation}:${claimId}`;
    }
    return sealProgrammableDepositEvidence(this.#vault, this.#clock, {
      operation,
      institutionId,
      claimId,
      correlationId,
      payload,
    });
  }
}

function claimIdFrom(input: IssueClaimInput): string {
  return createHash('sha256')
    .update(
      [
        input.institutionId,
        input.underlyingLiabilityRef,
        input.idempotencyKey,
        input.nominalAmountMinorUnits.toString(),
      ].join('\0'),
    )
    .digest('hex')
    .slice(0, 32);
}

function defaultTransferRestrictions(jurisdiction: InstitutionalDepositClaim['jurisdiction']): InstitutionalDepositClaim['transferRestrictions'] {
  return Object.freeze({
    transferable: true,
    permittedHolderClasses: Object.freeze(['INSTITUTIONAL_QUALIFIED', 'REGULATED_CUSTODY']),
    jurisdictionalCaps: Object.freeze([jurisdiction]),
    partialTransferAllowed: true,
    minTransferMinorUnits: 1n,
  });
}

function defaultRedemptionConditions(): InstitutionalDepositClaim['redemptionConditions'] {
  return Object.freeze({
    redeemableAt: 'INSTITUTION_CONFIRMATION',
    noticePeriodHours: 0,
    settlementLagBusinessDays: 1,
    restrictedUntilUtc: null,
  });
}