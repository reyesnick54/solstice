/**
 * Liability conservation — outstanding programmable claims must not exceed
 * institution-verified funding without separate authorization.
 */

import type { InstitutionalDepositClaim } from './types.ts';

export type LiabilityConservationLedger = {
  readonly institutionId: string;
  readonly currency: string;
  readonly underlyingLiabilityRef: string;
  readonly authorizedClaimableMinorUnits: bigint;
  readonly outstandingClaimMinorUnits: bigint;
};

export class ConservationRegistry {
  readonly #liabilityToClaim = new Map<string, string>();
  readonly #ledgers = new Map<string, LiabilityConservationLedger>();

  private ledgerKey(institutionId: string, liabilityRef: string): string {
    return `${institutionId}\0${liabilityRef}`;
  }

  liabilityClaimed(liabilityRef: string, institutionId: string): string | null {
    const key = this.ledgerKey(institutionId, liabilityRef);
    return this.#liabilityToClaim.get(key) ?? null;
  }

  registerLiability(input: {
    readonly institutionId: string;
    readonly currency: string;
    readonly underlyingLiabilityRef: string;
    readonly authorizedClaimableMinorUnits: bigint;
  }): void {
    const key = this.ledgerKey(input.institutionId, input.underlyingLiabilityRef);
    if (this.#ledgers.has(key)) {
      return;
    }
    this.#ledgers.set(
      key,
      Object.freeze({
        institutionId: input.institutionId,
        currency: input.currency,
        underlyingLiabilityRef: input.underlyingLiabilityRef,
        authorizedClaimableMinorUnits: input.authorizedClaimableMinorUnits,
        outstandingClaimMinorUnits: 0n,
      }),
    );
  }

  assertCanIssue(input: {
    readonly institutionId: string;
    readonly underlyingLiabilityRef: string;
    readonly amountMinorUnits: bigint;
  }): { readonly ok: true } | { readonly ok: false; readonly code: 'PDC_LIABILITY_DUPLICATE' | 'PDC_CONSERVATION_VIOLATION' } {
    const key = this.ledgerKey(input.institutionId, input.underlyingLiabilityRef);
    const existingClaim = this.#liabilityToClaim.get(key);
    if (existingClaim) {
      return { ok: false, code: 'PDC_LIABILITY_DUPLICATE' };
    }
    const ledger = this.#ledgers.get(key);
    if (!ledger) {
      return { ok: false, code: 'PDC_CONSERVATION_VIOLATION' };
    }
    if (ledger.outstandingClaimMinorUnits + input.amountMinorUnits > ledger.authorizedClaimableMinorUnits) {
      return { ok: false, code: 'PDC_CONSERVATION_VIOLATION' };
    }
    return { ok: true };
  }

  bindClaimToLiability(claim: InstitutionalDepositClaim): void {
    const key = this.ledgerKey(claim.issuingInstitutionId, claim.underlyingLiabilityRef);
    this.#liabilityToClaim.set(key, claim.claimId);
    const ledger = this.#ledgers.get(key);
    if (!ledger) {
      throw new Error('conservation ledger missing for issued claim');
    }
    const next: LiabilityConservationLedger = Object.freeze({
      ...ledger,
      outstandingClaimMinorUnits: ledger.outstandingClaimMinorUnits + claim.nominalAmountMinorUnits,
    });
    this.#ledgers.set(key, next);
  }

  adjustOutstanding(claim: InstitutionalDepositClaim, deltaMinorUnits: bigint): void {
    const key = this.ledgerKey(claim.issuingInstitutionId, claim.underlyingLiabilityRef);
    const ledger = this.#ledgers.get(key);
    if (!ledger) {
      throw new Error('conservation ledger missing');
    }
    const nextOutstanding = ledger.outstandingClaimMinorUnits + deltaMinorUnits;
    if (nextOutstanding < 0n) {
      throw new Error('conservation underflow');
    }
    if (nextOutstanding > ledger.authorizedClaimableMinorUnits) {
      throw new Error('conservation overflow');
    }
    this.#ledgers.set(
      key,
      Object.freeze({
        ...ledger,
        outstandingClaimMinorUnits: nextOutstanding,
      }),
    );
  }

  ledgerFor(institutionId: string, liabilityRef: string): LiabilityConservationLedger | null {
    return this.#ledgers.get(this.ledgerKey(institutionId, liabilityRef)) ?? null;
  }

  totalOutstandingForInstitution(institutionId: string, currency: string): bigint {
    let total = 0n;
    for (const row of this.#ledgers.values()) {
      if (row.institutionId === institutionId && row.currency === currency) {
        total += row.outstandingClaimMinorUnits;
      }
    }
    return total;
  }
}