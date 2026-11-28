import type { InstitutionalDepositClaim } from './types.ts';

export class ProgrammableDepositClaimStore {
  readonly #claims = new Map<string, InstitutionalDepositClaim>();
  readonly #idempotency = new Map<string, string>();

  get(claimId: string): InstitutionalDepositClaim | null {
    return this.#claims.get(claimId) ?? null;
  }

  listByInstitution(institutionId: string): readonly InstitutionalDepositClaim[] {
    return Object.freeze([...this.#claims.values()].filter((row) => row.issuingInstitutionId === institutionId));
  }

  listByHolder(holderId: string): readonly InstitutionalDepositClaim[] {
    return Object.freeze([...this.#claims.values()].filter((row) => row.authorizedHolderId === holderId));
  }

  claimForIdempotency(key: string): InstitutionalDepositClaim | null {
    const claimId = this.#idempotency.get(key);
    if (!claimId) {
      return null;
    }
    return this.get(claimId);
  }

  put(claim: InstitutionalDepositClaim, idempotencyKey?: string): void {
    this.#claims.set(claim.claimId, claim);
    if (idempotencyKey) {
      this.#idempotency.set(idempotencyKey, claim.claimId);
    }
  }
}