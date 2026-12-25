/** In-memory sealed package store (SIMULATION). Plaintext never indexed by public digests. */

import type { AeadHmacCommitmentV1 } from '@solstice/security';

export type SealedTestimonyPackageV1 = Readonly<{
  readonly testimonyId: string;
  readonly commitmentDigest: string;
  readonly partnerId: string;
  readonly monthBucket: string;
  readonly sealed: AeadHmacCommitmentV1;
}>;

export interface SealedPackageStore {
  put(pkg: SealedTestimonyPackageV1): void;
  getByTestimonyId(testimonyId: string): SealedTestimonyPackageV1 | null;
  deleteByTestimonyId(testimonyId: string): boolean;
  list(): readonly SealedTestimonyPackageV1[];
}

export class InMemorySealedPackageStore implements SealedPackageStore {
  readonly #map = new Map<string, SealedTestimonyPackageV1>();

  put(pkg: SealedTestimonyPackageV1): void {
    this.#map.set(pkg.testimonyId, Object.freeze({ ...pkg }));
  }

  getByTestimonyId(testimonyId: string): SealedTestimonyPackageV1 | null {
    return this.#map.get(testimonyId) ?? null;
  }

  deleteByTestimonyId(testimonyId: string): boolean {
    return this.#map.delete(testimonyId);
  }

  list(): readonly SealedTestimonyPackageV1[] {
    return Object.freeze([...this.#map.values()]);
  }
}