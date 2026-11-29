import type { PegClaimOccupancy, PegClaimPort } from './types.ts';

export class InMemoryPegClaimPort implements PegClaimPort {
  private readonly claims = new Map<string, PegClaimOccupancy>();

  registerOccupancy(occupancy: PegClaimOccupancy): { readonly ok: true } | { readonly ok: false; readonly code: string } {
    const key = `${occupancy.productiveAssetId}::${occupancy.claimFingerprint}`;
    const existing = this.claims.get(key);
    if (existing?.reservationId && existing.reservationId !== occupancy.reservationId) {
      return { ok: false, code: 'DUPLICATE_CLAIM' };
    }
    this.claims.set(key, Object.freeze({ ...occupancy }));
    return { ok: true };
  }

  releaseOccupancy(claimFingerprint: string): void {
    for (const [key, value] of this.claims.entries()) {
      if (value.claimFingerprint === claimFingerprint) {
        this.claims.delete(key);
      }
    }
  }

  findDuplicate(assetId: string, fingerprint: string): PegClaimOccupancy | undefined {
    return this.claims.get(`${assetId}::${fingerprint}`);
  }
}