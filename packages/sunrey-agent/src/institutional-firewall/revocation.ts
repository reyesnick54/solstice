import type { UtcInstant } from '../../../domain/src/time.ts';

export type RevocationRecord = {
  readonly subjectKind: 'AGENT' | 'MANDATE' | 'CREDENTIAL';
  readonly subjectId: string;
  readonly institutionId: string;
  readonly revokedAt: UtcInstant;
  readonly reason: string;
};

export type EmergencyIsolationState = {
  readonly institutionId: string;
  readonly isolated: boolean;
  readonly isolatedAt: UtcInstant | null;
  readonly reason: string | null;
};

export class AgentFirewallRevocationRegistry {
  private readonly revocations = new Map<string, RevocationRecord>();
  private readonly emergency = new Map<string, EmergencyIsolationState>();

  private key(kind: RevocationRecord['subjectKind'], subjectId: string, institutionId: string): string {
    return `${kind}::${institutionId}::${subjectId}`;
  }

  revoke(record: RevocationRecord): void {
    this.revocations.set(this.key(record.subjectKind, record.subjectId, record.institutionId), Object.freeze(record));
  }

  isRevoked(kind: RevocationRecord['subjectKind'], subjectId: string, institutionId: string): boolean {
    return this.revocations.has(this.key(kind, subjectId, institutionId));
  }

  activateEmergencyIsolation(input: { readonly institutionId: string; readonly at: UtcInstant; readonly reason: string }): void {
    this.emergency.set(
      input.institutionId,
      Object.freeze({
        institutionId: input.institutionId,
        isolated: true,
        isolatedAt: input.at,
        reason: input.reason,
      }),
    );
  }

  clearEmergencyIsolation(institutionId: string): void {
    this.emergency.set(
      institutionId,
      Object.freeze({
        institutionId,
        isolated: false,
        isolatedAt: null,
        reason: null,
      }),
    );
  }

  emergencyState(institutionId: string): EmergencyIsolationState {
    return (
      this.emergency.get(institutionId) ??
      Object.freeze({
        institutionId,
        isolated: false,
        isolatedAt: null,
        reason: null,
      })
    );
  }
}