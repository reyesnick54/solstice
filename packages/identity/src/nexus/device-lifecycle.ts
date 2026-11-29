import { createHash } from 'node:crypto';

import type { UtcInstant } from '../../../domain/src/time.ts';
import type { SeiAssuranceClassification } from './types.ts';

export type EnrolledDeviceCredential = {
  readonly deviceCredentialId: string;
  readonly deviceId: string;
  readonly ownerIdentityId: string;
  readonly enrollmentAssurance: SeiAssuranceClassification;
  readonly deviceIdentityKeyId: string;
  readonly enrolledAt: UtcInstant;
  readonly revokedAt: UtcInstant | null;
};

export class SeiDeviceCredentialRegistry {
  readonly #devices = new Map<string, EnrolledDeviceCredential>();

  enroll(input: {
    readonly deviceId: string;
    readonly ownerIdentityId: string;
    readonly enrollmentAssurance: SeiAssuranceClassification;
    readonly deviceIdentityKeyId: string;
    readonly enrolledAt: UtcInstant;
    readonly authorizeEnrollment: () => boolean;
  }): EnrolledDeviceCredential | { readonly code: 'UNAUTHORIZED_DEVICE_ENROLLMENT' } {
    if (!input.authorizeEnrollment()) {
      return { code: 'UNAUTHORIZED_DEVICE_ENROLLMENT' };
    }
    const deviceCredentialId = `dev_cred_${createHash('sha256')
      .update(`${input.ownerIdentityId}:${input.deviceId}`)
      .digest('hex')
      .slice(0, 20)}`;
    const record = Object.freeze({
      deviceCredentialId,
      deviceId: input.deviceId,
      ownerIdentityId: input.ownerIdentityId,
      enrollmentAssurance: input.enrollmentAssurance,
      deviceIdentityKeyId: input.deviceIdentityKeyId,
      enrolledAt: input.enrolledAt,
      revokedAt: null,
    });
    this.#devices.set(deviceCredentialId, record);
    return record;
  }

  revoke(deviceCredentialId: string, revokedAt: UtcInstant): EnrolledDeviceCredential | undefined {
    const current = this.#devices.get(deviceCredentialId);
    if (!current) {
      return undefined;
    }
    const updated = Object.freeze({ ...current, revokedAt });
    this.#devices.set(deviceCredentialId, updated);
    return updated;
  }

  get(deviceCredentialId: string): EnrolledDeviceCredential | undefined {
    return this.#devices.get(deviceCredentialId);
  }

  isActive(deviceCredentialId: string, now: UtcInstant): boolean {
    const row = this.#devices.get(deviceCredentialId);
    if (!row) {
      return false;
    }
    if (row.revokedAt !== null && row.revokedAt <= now) {
      return false;
    }
    return true;
  }
}