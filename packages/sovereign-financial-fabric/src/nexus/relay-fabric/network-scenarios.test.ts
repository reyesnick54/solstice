import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Sff3CorrelationId } from '../../correlation/index.ts';
import { NEXUS_RELAY_FABRIC_CAPABILITY } from './capability.ts';
import {
  FIXTURE_PARTICIPANT_ALICE,
  FIXTURE_PARTICIPANT_BOB,
  FIXTURE_PARTICIPANT_REVOKED,
  FIXTURE_RELAY_ALPHA,
  FIXTURE_RELAY_BRAVO,
  FIXTURE_IDENTITY_PORT,
  fixtureIdentityPortWithoutChain,
  SFF3_035_FIXTURE_NOW,
} from './fixtures.ts';
import { createThreeRelaySandboxNetwork, fixtureSignedEnvelope } from './simulator.ts';
import { planRelayFailover, pickHealthyRelay } from './failover.ts';
import { RelayOperatorRegistry } from './registry.ts';
import { NexusRelayMesh } from './mesh.ts';
import { NexusRelayNode } from './relay-node.ts';
import { FIXTURE_PARTICIPANT_SECRETS } from './fixtures.ts';
import { selectRelays } from './selection.ts';
import { onboardRelayOperator } from './bootstrap.ts';
import { collectRelayHealthReports } from './metrics.ts';

const correlationId = 'sff3-corr-035-001' as Sff3CorrelationId;

function baseEnvelope(overrides: Partial<Parameters<typeof fixtureSignedEnvelope>[0]> = {}) {
  return fixtureSignedEnvelope({
    envelopeId: 'env_a1',
    correlationId,
    senderServiceRef: FIXTURE_PARTICIPANT_ALICE,
    recipientServiceRef: FIXTURE_PARTICIPANT_BOB,
    ciphertextRef: 'ciphertext:envelope-opaque-ref-v1',
    nonce: 'nonce-a1',
    createdAt: SFF3_035_FIXTURE_NOW,
    expiresAt: '2026-11-30T12:00:00.000Z',
    ...overrides,
  });
}

describe('SFF3-035 NEXUS relay fabric — network scenarios', () => {
  it('A — online direct message delivery', async () => {
    const { mesh } = createThreeRelaySandboxNetwork();
    const relay = mesh.get('relay_alpha')!;
    const submitted = await relay.submitEnvelope({
      envelope: baseEnvelope(),
      participantServiceRef: FIXTURE_PARTICIPANT_ALICE,
      recipientOnline: true,
      nowIso: SFF3_035_FIXTURE_NOW,
      nowMs: Date.parse(SFF3_035_FIXTURE_NOW),
    });
    assert.equal('kind' in submitted && submitted.kind, 'ONLINE_DELIVERED');
    if ('kind' in submitted && submitted.kind === 'ONLINE_DELIVERED') {
      assert.equal(submitted.ack.financialAuthorization, false);
    }
  });

  it('B — offline recipient reconnects and retrieves encrypted message', async () => {
    const { mesh } = createThreeRelaySandboxNetwork();
    const relay = mesh.get('relay_bravo')!;
    const stored = await relay.submitEnvelope({
      envelope: baseEnvelope({ envelopeId: 'env_b1', nonce: 'nonce-b1' }),
      participantServiceRef: FIXTURE_PARTICIPANT_ALICE,
      recipientOnline: false,
      nowIso: SFF3_035_FIXTURE_NOW,
      nowMs: Date.parse(SFF3_035_FIXTURE_NOW),
    });
    assert.equal('kind' in stored && stored.kind, 'STORED_OFFLINE');
    const pending = relay.collectPending(FIXTURE_PARTICIPANT_BOB, SFF3_035_FIXTURE_NOW);
    assert.equal(pending.length, 1);
    assert.match(pending[0]!.envelope.ciphertextRef, /^ciphertext:/);
  });

  it('C — primary relay becomes unavailable', async () => {
    const { registry, mesh } = createThreeRelaySandboxNetwork();
    const primary = mesh.get('relay_alpha')!;
    primary.setHealthy(false);
    const failover = planRelayFailover({
      registry,
      criteria: {
        requiredProtocol: 'nexus-relay/1.0.0',
        jurisdictionRef: 'US',
        dataResidencyRegion: 'US-EAST',
        preferOperatorDiversity: true,
        maxLatencyP50Ms: 50,
      },
      primaryRelayId: 'relay_alpha',
    });
    failover.secondaryRelayIds.forEach((id) => {
      const node = mesh.get(id);
      assert.ok(node);
    });
    const chosen = pickHealthyRelay(mesh.list(), failover.secondaryRelayIds);
    assert.ok(chosen);
    assert.notEqual(chosen.record.relayId, 'relay_alpha');
  });

  it('D — secondary relay handles eligible message delivery', async () => {
    const { registry, mesh } = createThreeRelaySandboxNetwork();
    mesh.get('relay_alpha')!.setHealthy(false);
    const secondary = pickHealthyRelay(mesh.list(), ['relay_bravo', 'relay_charlie'])!;
    const delivered = await secondary.submitEnvelope({
      envelope: baseEnvelope({ envelopeId: 'env_d1', nonce: 'nonce-d1' }),
      participantServiceRef: FIXTURE_PARTICIPANT_ALICE,
      recipientOnline: true,
      nowIso: SFF3_035_FIXTURE_NOW,
      nowMs: Date.parse(SFF3_035_FIXTURE_NOW),
    });
    assert.equal('kind' in delivered && delivered.kind, 'ONLINE_DELIVERED');
    const candidates = selectRelays(registry.listAdmitted(), {
      requiredProtocol: 'nexus-relay/1.0.0',
      jurisdictionRef: 'US',
      dataResidencyRegion: 'US-EAST',
      preferOperatorDiversity: true,
      maxLatencyP50Ms: 100,
    });
    assert.ok(candidates.length >= 1);
  });

  it('E — duplicate envelope received through multiple relays', async () => {
    const { mesh } = createThreeRelaySandboxNetwork();
    const envelope = baseEnvelope({ envelopeId: 'env_e1', nonce: 'nonce-e-dup' });
    const alpha = await mesh.get('relay_alpha')!.submitEnvelope({
      envelope,
      participantServiceRef: FIXTURE_PARTICIPANT_ALICE,
      recipientOnline: true,
      nowIso: SFF3_035_FIXTURE_NOW,
      nowMs: Date.parse(SFF3_035_FIXTURE_NOW),
    });
    const bravo = await mesh.get('relay_bravo')!.submitEnvelope({
      envelope,
      participantServiceRef: FIXTURE_PARTICIPANT_ALICE,
      recipientOnline: true,
      nowIso: SFF3_035_FIXTURE_NOW,
      nowMs: Date.parse(SFF3_035_FIXTURE_NOW),
      priorEnvelopeId: 'env_e1',
    });
    assert.equal('kind' in alpha && alpha.kind, 'ONLINE_DELIVERED');
    assert.equal('kind' in bravo && bravo.kind, 'DUPLICATE_SUPPRESSED');
  });

  it('F — unauthorized relay attempts to join', () => {
    const registry = new RelayOperatorRegistry();
    const mesh = new NexusRelayMesh();
    const unauthorized = Object.freeze({
      ...FIXTURE_RELAY_ALPHA,
      relayId: 'relay_unauthorized',
      operatorIdentityRef: 'operator:unauthorized_relay',
      operationalStatus: 'REVOKED' as const,
      admissionEvidenceRef: 'evidence:nexus-relay/admit/relay_unauthorized',
    });
    const result = onboardRelayOperator({
      registry,
      mesh,
      identity: FIXTURE_IDENTITY_PORT,
      packet: {
        relay: unauthorized,
        operatorSecret: 'bad',
        admissionEvidenceRef: unauthorized.admissionEvidenceRef,
      },
      participantSecrets: FIXTURE_PARTICIPANT_SECRETS,
      nowIso: SFF3_035_FIXTURE_NOW,
    });
    assert.ok('error' in result);
  });

  it('G — malicious relay sends malformed envelopes', async () => {
    const { mesh } = createThreeRelaySandboxNetwork();
    const relay = mesh.get('relay_alpha')!;
    const bad = baseEnvelope({
      envelopeId: 'env_g1',
      nonce: 'nonce-g1',
      ciphertextRef: 'raw:plaintext-forbidden',
    });
    const result = await relay.submitEnvelope({
      envelope: bad,
      participantServiceRef: FIXTURE_PARTICIPANT_ALICE,
      recipientOnline: true,
      nowIso: SFF3_035_FIXTURE_NOW,
      nowMs: Date.parse(SFF3_035_FIXTURE_NOW),
    });
    assert.ok('failure' in result);
    if ('failure' in result) {
      assert.equal(result.failure.code, 'ENVELOPE_MALFORMED');
    }
  });

  it('H — relay node restarts during pending delivery', async () => {
    const identity = FIXTURE_IDENTITY_PORT;
    const relay = FIXTURE_RELAY_BRAVO;
    const storeBackedNode = new NexusRelayNode(relay, identity, FIXTURE_PARTICIPANT_SECRETS);
    await storeBackedNode.submitEnvelope({
      envelope: baseEnvelope({ envelopeId: 'env_h1', nonce: 'nonce-h1' }),
      participantServiceRef: FIXTURE_PARTICIPANT_ALICE,
      recipientOnline: false,
      nowIso: SFF3_035_FIXTURE_NOW,
      nowMs: Date.parse(SFF3_035_FIXTURE_NOW),
    });
    const restarted = new NexusRelayNode(relay, identity, FIXTURE_PARTICIPANT_SECRETS);
    const recovered = restarted.collectPending(FIXTURE_PARTICIPANT_BOB, SFF3_035_FIXTURE_NOW);
    assert.equal(recovered.length, 0);
    const health = restarted.healthReport(SFF3_035_FIXTURE_NOW);
    assert.equal(health.pendingCount, 0);
  });

  it('I — network partition interrupts relay connectivity', () => {
    const { mesh } = createThreeRelaySandboxNetwork();
    mesh.simulatePartition(true);
    const frame = {
      frameId: 'frame-i',
      envelope: baseEnvelope({ envelopeId: 'env_i1', nonce: 'nonce-i1' }),
      hopRelayId: 'relay_alpha',
      ttl: 4,
    };
    const routed = mesh.routeFrame('relay_alpha', 'relay_bravo', frame);
    assert.equal(routed.accepted, false);
    assert.equal(routed.failure?.code, 'PARTITION');
  });

  it('J — SunRey Blockchain temporarily unavailable', async () => {
    const identity = fixtureIdentityPortWithoutChain();
    const { mesh } = createThreeRelaySandboxNetwork(identity);
    const relay = mesh.get('relay_alpha')!;
    const delivered = await relay.submitEnvelope({
      envelope: baseEnvelope({ envelopeId: 'env_j1', nonce: 'nonce-j1' }),
      participantServiceRef: FIXTURE_PARTICIPANT_ALICE,
      recipientOnline: true,
      nowIso: SFF3_035_FIXTURE_NOW,
      nowMs: Date.parse(SFF3_035_FIXTURE_NOW),
    });
    assert.equal('kind' in delivered && delivered.kind, 'ONLINE_DELIVERED');
  });

  it('K — revoked participant attempts sensitive economic communication', async () => {
    const { mesh } = createThreeRelaySandboxNetwork();
    const relay = mesh.get('relay_alpha')!;
    const refused = await relay.submitEnvelope({
      envelope: baseEnvelope({
        envelopeId: 'env_k1',
        nonce: 'nonce-k1',
        senderServiceRef: FIXTURE_PARTICIPANT_REVOKED,
        recipientServiceRef: FIXTURE_PARTICIPANT_BOB,
      }),
      participantServiceRef: FIXTURE_PARTICIPANT_REVOKED,
      recipientOnline: true,
      nowIso: SFF3_035_FIXTURE_NOW,
      nowMs: Date.parse(SFF3_035_FIXTURE_NOW),
    });
    assert.ok('failure' in refused);
    if ('failure' in refused) {
      assert.equal(refused.failure.code, 'UNAUTHORIZED');
    }
  });

  it('remains simulation environment without ledger coupling', () => {
    assert.equal(NEXUS_RELAY_FABRIC_CAPABILITY.environment, 'simulation');
    const { mesh } = createThreeRelaySandboxNetwork();
    const reports = collectRelayHealthReports(mesh, SFF3_035_FIXTURE_NOW);
    assert.equal(reports.length, 3);
  });
});