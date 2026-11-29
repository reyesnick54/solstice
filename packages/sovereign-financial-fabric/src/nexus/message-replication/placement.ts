import type {
  EncryptedMessageObject,
  ParticipantReplicationPreferences,
  RelayOperatorProfile,
  ReplicationPolicy,
} from './types.ts';

export type PlacementDecision = {
  readonly selected: readonly RelayOperatorProfile[];
  readonly rejected: readonly { readonly relayRef: string; readonly reason: string }[];
  readonly residencyOverridesApplied: boolean;
};

function canStoreRetention(
  relay: RelayOperatorProfile,
  retention: EncryptedMessageObject['retentionClassification'],
): boolean {
  return relay.supportedRetention.includes(retention);
}

function residencyPermits(
  relay: RelayOperatorProfile,
  policy: ReplicationPolicy,
  messageJurisdiction: string | null,
): boolean {
  if (policy.blockedJurisdictions.includes(relay.jurisdiction)) {
    return false;
  }
  if (policy.allowedJurisdictions.length > 0 && !policy.allowedJurisdictions.includes(relay.jurisdiction)) {
    return false;
  }
  if (messageJurisdiction && relay.jurisdiction !== messageJurisdiction) {
    if (policy.allowedJurisdictions.length > 0) {
      return policy.allowedJurisdictions.includes(relay.jurisdiction);
    }
  }
  return true;
}

function distinctFailureDomains(selected: readonly RelayOperatorProfile[]): boolean {
  const domains = new Set(selected.map((r) => r.failureDomain));
  return domains.size === selected.length;
}

function distinctOperators(selected: readonly RelayOperatorProfile[]): boolean {
  const ops = new Set(selected.map((r) => r.operatorRef));
  return ops.size === selected.length;
}

export class ReplicationPlacementEngine {
  evaluate(input: {
    readonly message: EncryptedMessageObject;
    readonly policy: ReplicationPolicy;
    readonly candidates: readonly RelayOperatorProfile[];
    readonly preferences: ParticipantReplicationPreferences | null;
    readonly messageJurisdiction: string | null;
    readonly nowUtc: string;
  }): PlacementDecision {
    const rejected: { relayRef: string; reason: string }[] = [];
    const scored: { relay: RelayOperatorProfile; score: number }[] = [];

    for (const relay of input.candidates) {
      if (!relay.available) {
        rejected.push({ relayRef: relay.relayRef, reason: 'RELAY_UNAVAILABLE' });
        continue;
      }
      if (!relay.securityQualified) {
        rejected.push({ relayRef: relay.relayRef, reason: 'SECURITY_NOT_QUALIFIED' });
        continue;
      }
      if (!canStoreRetention(relay, input.message.retentionClassification)) {
        rejected.push({ relayRef: relay.relayRef, reason: 'RETENTION_CAPABILITY_MISMATCH' });
        continue;
      }
      if (!residencyPermits(relay, input.policy, input.messageJurisdiction)) {
        rejected.push({ relayRef: relay.relayRef, reason: 'RESIDENCY_HARD_BLOCK' });
        continue;
      }
      if (input.preferences?.blockedRelayRefs.includes(relay.relayRef)) {
        rejected.push({ relayRef: relay.relayRef, reason: 'PARTICIPANT_BLOCKED' });
        continue;
      }
      if (
        input.preferences?.requireCrossBorderRestriction &&
        input.messageJurisdiction &&
        relay.jurisdiction !== input.messageJurisdiction
      ) {
        rejected.push({ relayRef: relay.relayRef, reason: 'CROSS_JURISDICTION_BLOCKED' });
        continue;
      }
      const freeBytes = relay.storageCapacityBytes - relay.storageUsedBytes;
      const payloadBytes = Buffer.byteLength(input.message.encryptedPayload, 'utf8');
      if (freeBytes < payloadBytes) {
        rejected.push({ relayRef: relay.relayRef, reason: 'STORAGE_CAPACITY' });
        continue;
      }

      let score = 1000 - relay.networkLatencyMsP95;
      score += relay.attestedUptimeRatio * 100;
      if (relay.independenceClass === 'INDEPENDENT_OPERATOR') {
        score += 50;
      }
      if (input.preferences?.preferredRegions.includes(relay.region)) {
        score += 25;
      }
      scored.push({ relay, score });
    }

    scored.sort((a, b) => b.score - a.score);

    const selected: RelayOperatorProfile[] = [];
    for (const row of scored) {
      if (selected.length >= input.policy.targetReplicaCount) {
        break;
      }
      const trial = [...selected, row.relay];
      if (input.policy.requireDistinctFailureDomains && !distinctFailureDomains(trial)) {
        continue;
      }
      if (input.policy.requireIndependentOperators && !distinctOperators(trial)) {
        continue;
      }
      selected.push(row.relay);
    }

    return Object.freeze({
      selected: Object.freeze(selected),
      rejected: Object.freeze(rejected),
      residencyOverridesApplied: rejected.some((r) => r.reason === 'RESIDENCY_HARD_BLOCK'),
    });
  }

  /** Infrastructure redundancy is not proven operational decentralization. */
  describeIndependenceClaim(relays: readonly RelayOperatorProfile[]): string {
    const classes = new Set(relays.map((r) => r.independenceClass));
    if (classes.size === 1 && classes.has('SAME_PROCESS')) {
      return 'Multiple processes only; not independent operators.';
    }
    if (classes.has('INDEPENDENT_OPERATOR') && distinctOperators(relays)) {
      return 'Evidence suggests distinct independently controlled operators.';
    }
    return 'Mixed or shared infrastructure; decentralization not proven.';
  }
}