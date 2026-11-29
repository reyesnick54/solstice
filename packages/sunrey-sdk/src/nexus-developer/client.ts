import {
  NexusEmpSdk,
  type NexusEconomicMessageEnvelope,
} from '@solstice/sovereign-financial-fabric/nexus/economic-message-protocol';
import { createThreeRelaySandboxNetwork } from '@solstice/sovereign-financial-fabric/nexus/relay-fabric';
import { NexusMlsMessagingEngine } from '@solstice/sovereign-financial-fabric/nexus/messaging';
import {
  negotiateNexusProtocolVersion,
  type ProtocolNegotiationResult,
} from '@solstice/sovereign-financial-fabric/nexus/infrastructure-release-candidate';

export type NexusDeveloperClientOptions = {
  readonly messagingVersion?: string;
  readonly empVersion?: string;
  readonly relayEnvelopeVersion?: string;
  readonly apiBaseUrl?: string;
};

export class NexusDeveloperClient {
  readonly #messaging = new NexusMlsMessagingEngine();
  readonly #relaySandbox = createThreeRelaySandboxNetwork();
  readonly #effectiveMessagingVersion: string;

  constructor(options: NexusDeveloperClientOptions = {}) {
    const negotiated: ProtocolNegotiationResult = negotiateNexusProtocolVersion({
      clientMessagingVersion: options.messagingVersion ?? 'sunrey.nexus.messaging.simulation.v1',
      clientEmpVersion: options.empVersion ?? 'sunrey.sff3.emp.v1',
      clientRelayVersion: options.relayEnvelopeVersion ?? 'nexus-relay/1.0.0',
    });
    if (negotiated.outcome !== 'ACCEPT') {
      throw new Error(`NEXUS protocol negotiation refused: ${negotiated.code}`);
    }
    this.#effectiveMessagingVersion = negotiated.effectiveVersion;
    void options.apiBaseUrl;
  }

  messagingEngine(): NexusMlsMessagingEngine {
    return this.#messaging;
  }

  relaySandbox() {
    return this.#relaySandbox;
  }

  validateEconomicMessage(
    envelope: NexusEconomicMessageEnvelope,
    ctx: Parameters<typeof NexusEmpSdk.validateMessage>[1],
    payload: Parameters<typeof NexusEmpSdk.validateMessage>[2],
  ) {
    return NexusEmpSdk.validateMessage(envelope, ctx, payload);
  }

  effectiveProtocolVersion(): string {
    return this.#effectiveMessagingVersion;
  }
}