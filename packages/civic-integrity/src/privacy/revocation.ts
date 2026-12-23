/**
 * Credential revocation by digest only — never stores natural-person identifiers.
 */

import { civicRecordDigest } from '../codec/hash.ts';

export type RevocationListEntry = Readonly<{
  readonly sequence: number;
  readonly credentialDigest: string;
  readonly revokedAtUtc: string;
  readonly reasonCode: 'ISSUER_REVOKE' | 'EXPIRED' | 'POLICY';
  readonly entryDigest: string;
}>;

export class SkyreyCredentialRevocationList {
  private readonly log: RevocationListEntry[] = [];
  private readonly revoked = new Set<string>();

  revoke(input: Readonly<{
    readonly credentialDigest: string;
    readonly revokedAtUtc: string;
    readonly reasonCode: RevocationListEntry['reasonCode'];
  }>): RevocationListEntry {
    if (this.revoked.has(input.credentialDigest)) {
      throw new Error('credential already revoked');
    }
    const sequence = this.log.length;
    const entryDigest = civicRecordDigest('sunrey/civic/credential_revocation/v1', {
      sequence,
      credentialDigest: input.credentialDigest,
      revokedAtUtc: input.revokedAtUtc,
      reasonCode: input.reasonCode,
    });
    const entry = Object.freeze({
      sequence,
      credentialDigest: input.credentialDigest,
      revokedAtUtc: input.revokedAtUtc,
      reasonCode: input.reasonCode,
      entryDigest,
    });
    this.log.push(entry);
    this.revoked.add(input.credentialDigest);
    return entry;
  }

  isRevoked(credentialDigest: string): boolean {
    return this.revoked.has(credentialDigest);
  }

  entries(): readonly RevocationListEntry[] {
    return Object.freeze([...this.log]);
  }
}