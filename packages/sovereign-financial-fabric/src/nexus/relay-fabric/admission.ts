import type { RelayEnvelope } from './envelope.ts';
import type { NexusRelayFailure, RelayOperatorRecord } from './types.ts';

export type NexusRelayAdmissionPolicy = {
  readonly maxConnectionsPerParticipant: number;
  readonly maxMessagesPerWindow: number;
  readonly windowMs: number;
  readonly maxEnvelopeBytes: number;
  readonly maxPendingStorageBytes: number;
  readonly maxRetransmitAttempts: number;
};

export const DEFAULT_NEXUS_RELAY_ADMISSION_POLICY: NexusRelayAdmissionPolicy = Object.freeze({
  maxConnectionsPerParticipant: 8,
  maxMessagesPerWindow: 120,
  windowMs: 60_000,
  maxEnvelopeBytes: 65_536,
  maxPendingStorageBytes: 2_097_152,
  maxRetransmitAttempts: 3,
});

type ParticipantWindow = {
  count: number;
  windowStartMs: number;
};

export class NexusRelayAdmissionController {
  private readonly connections = new Map<string, number>();
  private readonly messageWindows = new Map<string, ParticipantWindow>();
  private readonly seenNonces = new Map<string, string>();
  private readonly retransmitCounts = new Map<string, number>();
  private readonly policy: NexusRelayAdmissionPolicy;

  constructor(policy: NexusRelayAdmissionPolicy = DEFAULT_NEXUS_RELAY_ADMISSION_POLICY) {
    this.policy = policy;
  }

  admitConnection(participantServiceRef: string): NexusRelayFailure | null {
    const current = this.connections.get(participantServiceRef) ?? 0;
    if (current >= this.policy.maxConnectionsPerParticipant) {
      return { code: 'QUOTA_EXCEEDED', message: 'connection quota exceeded' };
    }
    this.connections.set(participantServiceRef, current + 1);
    return null;
  }

  releaseConnection(participantServiceRef: string): void {
    const current = this.connections.get(participantServiceRef) ?? 0;
    if (current <= 1) {
      this.connections.delete(participantServiceRef);
    } else {
      this.connections.set(participantServiceRef, current - 1);
    }
  }

  admitRelayOperator(relay: RelayOperatorRecord): NexusRelayFailure | null {
    if (relay.operationalStatus === 'REVOKED') {
      return { code: 'RELAY_REVOKED', message: `relay ${relay.relayId} is revoked` };
    }
    if (relay.securityQualification === 'DISQUALIFIED') {
      return { code: 'UNAUTHORIZED', message: `relay ${relay.relayId} failed security qualification` };
    }
    return null;
  }

  checkRateLimit(participantServiceRef: string, nowMs: number): NexusRelayFailure | null {
    const window = this.messageWindows.get(participantServiceRef);
    if (!window || nowMs - window.windowStartMs > this.policy.windowMs) {
      this.messageWindows.set(participantServiceRef, { count: 1, windowStartMs: nowMs });
      return null;
    }
    if (window.count >= this.policy.maxMessagesPerWindow) {
      return { code: 'RATE_LIMITED', message: 'message rate limit exceeded' };
    }
    this.messageWindows.set(participantServiceRef, { count: window.count + 1, windowStartMs: window.windowStartMs });
    return null;
  }

  detectReplay(envelope: RelayEnvelope): NexusRelayFailure | null {
    const prior = this.seenNonces.get(envelope.nonce);
    if (prior && prior !== envelope.envelopeId) {
      return { code: 'REPLAY_DETECTED', message: 'nonce replay detected' };
    }
    if (!prior) {
      this.seenNonces.set(envelope.nonce, envelope.envelopeId);
    }
    return null;
  }

  noteRetransmit(envelopeId: string): NexusRelayFailure | null {
    const count = (this.retransmitCounts.get(envelopeId) ?? 0) + 1;
    this.retransmitCounts.set(envelopeId, count);
    if (count > this.policy.maxRetransmitAttempts) {
      return { code: 'QUOTA_EXCEEDED', message: 'retransmit bound exceeded' };
    }
    return null;
  }
}