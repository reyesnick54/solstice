import { createHash } from 'node:crypto';

import { civicDomainDigest, civicRecordDigest } from '../codec/hash.ts';
import { compareCodeUnits } from './fixed.ts';

export const SIMULATION_ISSUER_LINKABLE = 'SIMULATION_ISSUER_LINKABLE' as const;

export type VerifierTier = 'BASIC' | 'ESTABLISHED';

export type EpochVerifierRegistration = Readonly<{
  readonly epoch: string;
  readonly psiE: string;
  readonly pseudonym: string;
  readonly issuerId: string;
  readonly tier: VerifierTier;
  readonly conflicts: readonly string[];
  readonly languages: readonly string[];
}>;

export function verifierPseudonymFromSecret(secret: Uint8Array): string {
  return civicDomainDigest('sunrey/civic/verifier_pseudonym/v1', secret);
}

export function epochPseudonym(psi: string, epoch: string): string {
  const payload = Buffer.from(`${psi}\0${epoch}`, 'utf8');
  return civicDomainDigest('sunrey/civic/epoch_pseudonym/v1', payload);
}

export function claimNullifier(psiE: string, claimId: string, epoch: string): string {
  const payload = Buffer.from(`${psiE}\0${claimId}\0${epoch}`, 'utf8');
  return civicDomainDigest('sunrey/civic/nullifier/v1', payload);
}

/** Governed append-only issuer registry (two approvers per change). */
export class VerifierIssuerRegistry {
  private readonly log: Array<{ readonly issuerId: string; readonly publicKeyHex: string }> = [];
  private readonly active = new Map<string, string>();

  addIssuer(input: { readonly issuerId: string; readonly publicKeyHex: string; readonly approvers: readonly string[] }): void {
    const approvers = [...new Set(input.approvers.filter((id) => id.length > 0))].sort(compareCodeUnits);
    if (approvers.length < 2) {
      throw new Error('issuer registry changes need two distinct approvers');
    }
    if (this.active.has(input.issuerId)) {
      throw new Error(`issuer ${input.issuerId} already registered`);
    }
    this.active.set(input.issuerId, input.publicKeyHex);
    this.log.push({ issuerId: input.issuerId, publicKeyHex: input.publicKeyHex });
  }

  publicKey(issuerId: string): string | undefined {
    return this.active.get(issuerId);
  }

  registryDigest(): string {
    return civicRecordDigest('sunrey/civic/issuer_registry_event/v1', { log: this.log });
  }
}

export class EpochVerifierRegistry {
  private readonly byEpochPsi = new Map<string, EpochVerifierRegistration>();

  private key(epoch: string, psiE: string): string {
    return `${epoch}\0${psiE}`;
  }

  register(input: EpochVerifierRegistration): void {
    const k = this.key(input.epoch, input.psiE);
    if (this.byEpochPsi.has(k)) {
      throw new Error('duplicate epoch pseudonym registration');
    }
    this.byEpochPsi.set(k, Object.freeze({ ...input }));
  }

  issuerFor(epoch: string, psiE: string): string | undefined {
    return this.byEpochPsi.get(this.key(epoch, psiE))?.issuerId;
  }

  lookup(epoch: string, psiE: string): EpochVerifierRegistration | undefined {
    return this.byEpochPsi.get(this.key(epoch, psiE));
  }
}

/** Deterministic 32-byte secret for fixtures (not for production clients). */
export function fixtureSecret(label: string): Uint8Array {
  return createHash('sha256').update(`sunrey/civic/fixture-secret/v1\0${label}`, 'utf8').digest();
}