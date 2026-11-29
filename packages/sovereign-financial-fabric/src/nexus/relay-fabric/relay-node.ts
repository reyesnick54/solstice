import { relayEnvelopeByteSize, validateRelayEnvelopeShape, verifyRelayEnvelope } from './envelope.ts';
import type { RelayEnvelope } from './envelope.ts';
import {
  NexusRelayAdmissionController,
  DEFAULT_NEXUS_RELAY_ADMISSION_POLICY,
} from './admission.ts';
import { NexusRelayDeliveryEngine } from './delivery.ts';
import { EncryptedPendingMessageStore } from './store.ts';
import { negotiateTransportProtocol, openSimulatedEncryptedSession, wrapTransportFrame, type TransportFrame } from './transport.ts';
import type { NexusRelayHealthReport, NexusRelayFailure, RelayOperatorRecord } from './types.ts';
import {
  allowCachedIdentityWhenChainUnavailable,
  identityRefusal,
  type NexusRelayIdentityPort,
} from './identity-port.ts';
import type { DeliveryResult } from './delivery.ts';
import type { NexusRelayDuplicateTracker } from './duplicate-tracker.ts';

export class NexusRelayNode {
  private healthy = true;
  private readonly admission = new NexusRelayAdmissionController();
  private readonly store: EncryptedPendingMessageStore;
  private readonly delivery: NexusRelayDeliveryEngine;
  private upstreamRelays = new Set<string>();
  private connectionCount = 0;
  private readonly outboundFrames: TransportFrame[] = [];

  readonly record: RelayOperatorRecord;
  private readonly identity: NexusRelayIdentityPort;
  private readonly participantSecrets: ReadonlyMap<string, string>;

  constructor(
    record: RelayOperatorRecord,
    identity: NexusRelayIdentityPort,
    participantSecrets: ReadonlyMap<string, string>,
    crossRelayTracker: NexusRelayDuplicateTracker | null = null,
  ) {
    this.record = record;
    this.identity = identity;
    this.participantSecrets = participantSecrets;
    this.store = new EncryptedPendingMessageStore(record.capabilities.maxPendingBytes);
    this.delivery = new NexusRelayDeliveryEngine(this.store, record.relayId, crossRelayTracker);
  }

  connectUpstream(relayId: string): void {
    this.upstreamRelays.add(relayId);
  }

  setHealthy(healthy: boolean): void {
    this.healthy = healthy;
  }

  isHealthy(): boolean {
    return this.healthy && this.record.operationalStatus === 'ADMITTED';
  }

  admitOperator(nowIso: string): NexusRelayFailure | null {
    return this.admission.admitRelayOperator(this.record);
  }

  async acceptParticipantConnection(input: {
    readonly participantServiceRef: string;
    readonly clientProtocolVersions: readonly string[];
    readonly nowIso: string;
    readonly nowMs: number;
  }): Promise<
    | { readonly session: ReturnType<typeof openSimulatedEncryptedSession> }
    | { readonly failure: NexusRelayFailure }
  > {
    if (!this.isHealthy()) {
      return { failure: { code: 'RELAY_UNAVAILABLE', message: 'relay unhealthy' } };
    }
    const operatorAttestation = await this.identity.verifyOperator(this.record.operatorIdentityRef, input.nowIso);
    const operatorRefusal = identityRefusal(operatorAttestation);
    if (operatorRefusal) {
      return { failure: operatorRefusal };
    }

    const participant = await this.identity.verifyParticipant(input.participantServiceRef, input.nowIso);
    const chainCached = allowCachedIdentityWhenChainUnavailable(participant);
    const participantRefusal = identityRefusal(participant) ?? chainCached;
    if (participantRefusal) {
      return { failure: participantRefusal };
    }

    const connRefusal = this.admission.admitConnection(input.participantServiceRef);
    if (connRefusal) {
      return { failure: connRefusal };
    }

    const negotiated = negotiateTransportProtocol(input.clientProtocolVersions, this.record.protocolVersions);
    if (!negotiated) {
      this.admission.releaseConnection(input.participantServiceRef);
      return { failure: { code: 'ENVELOPE_MALFORMED', message: 'protocol negotiation failed' } };
    }

    this.connectionCount += 1;
    const session = openSimulatedEncryptedSession({
      participantServiceRef: input.participantServiceRef,
      relayId: this.record.relayId,
      negotiatedProtocol: negotiated,
      nowIso: input.nowIso,
    });
    void input.nowMs;
    return { session };
  }

  async submitEnvelope(input: {
    readonly envelope: RelayEnvelope;
    readonly participantServiceRef: string;
    readonly recipientOnline: boolean;
    readonly nowIso: string;
    readonly nowMs: number;
    readonly priorEnvelopeId?: string;
  }): Promise<DeliveryResult | { readonly failure: NexusRelayFailure }> {
    if (!this.isHealthy()) {
      return { failure: { code: 'RELAY_UNAVAILABLE', message: 'relay unhealthy' } };
    }

    const rateRefusal = this.admission.checkRateLimit(input.participantServiceRef, input.nowMs);
    if (rateRefusal) {
      return { failure: rateRefusal };
    }

    const replayRefusal = this.admission.detectReplay(input.envelope);
    if (replayRefusal) {
      return { failure: replayRefusal };
    }

    const shapeError = validateRelayEnvelopeShape(input.envelope, input.nowIso);
    if (shapeError) {
      return {
        failure: {
          code: shapeError.includes('expired') ? 'ENVELOPE_EXPIRED' : 'ENVELOPE_MALFORMED',
          message: shapeError,
        },
      };
    }

    if (relayEnvelopeByteSize(input.envelope) > DEFAULT_NEXUS_RELAY_ADMISSION_POLICY.maxEnvelopeBytes) {
      return { failure: { code: 'QUOTA_EXCEEDED', message: 'envelope too large' } };
    }

    const secret = this.participantSecrets.get(input.participantServiceRef);
    if (!secret || !verifyRelayEnvelope(input.envelope, secret)) {
      return { failure: { code: 'UNAUTHORIZED', message: 'envelope signature invalid' } };
    }

    const participant = await this.identity.verifyParticipant(input.participantServiceRef, input.nowIso);
    const chainCached = allowCachedIdentityWhenChainUnavailable(participant);
    const participantRefusal = identityRefusal(participant) ?? chainCached;
    if (participantRefusal) {
      return { failure: participantRefusal };
    }

    const ciphertextBytes = Buffer.byteLength(input.envelope.ciphertextRef, 'utf8');
    const result = this.delivery.acceptForDelivery({
      envelope: input.envelope,
      nowIso: input.nowIso,
      recipientOnline: input.recipientOnline,
      ciphertextBytes,
      ...(input.priorEnvelopeId !== undefined ? { priorEnvelopeId: input.priorEnvelopeId } : {}),
    });
    if ('failure' in result) {
      return result;
    }
    if (result.kind === 'STORED_OFFLINE' || result.kind === 'ONLINE_DELIVERED') {
      this.outboundFrames.push(wrapTransportFrame(input.envelope, this.record.relayId));
    }
    return result;
  }

  forwardFrame(frame: TransportFrame): { readonly accepted: boolean; readonly failure?: NexusRelayFailure } {
    if (frame.ttl <= 0) {
      return { accepted: false, failure: { code: 'ENVELOPE_MALFORMED', message: 'ttl exhausted' } };
    }
    const retransmit = this.admission.noteRetransmit(frame.envelope.envelopeId);
    if (retransmit) {
      return { accepted: false, failure: retransmit };
    }
    this.outboundFrames.push(
      wrapTransportFrame(frame.envelope, this.record.relayId, frame.ttl - 1),
    );
    return { accepted: true };
  }

  collectPending(recipientServiceRef: string, nowIso: string) {
    return this.delivery.collectOffline(recipientServiceRef, nowIso);
  }

  drainOutboundFrames(): readonly TransportFrame[] {
    const frames = Object.freeze([...this.outboundFrames]);
    this.outboundFrames.length = 0;
    return frames;
  }

  healthReport(nowIso: string): NexusRelayHealthReport {
    const pending = this.store.metrics();
    return Object.freeze({
      relayId: this.record.relayId,
      asOf: nowIso,
      healthy: this.isHealthy(),
      protocolVersion: this.record.protocolVersions[0]!,
      pendingCount: pending.pendingCount,
      pendingBytes: pending.pendingBytes,
      connectionCount: this.connectionCount,
      upstreamRelayCount: this.upstreamRelays.size,
      transportP50Ms: this.record.availabilityHistory.at(-1)?.latencyP50Ms ?? 0,
    });
  }
}