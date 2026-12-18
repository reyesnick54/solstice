import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asAccountId, asCustomerId, asUtcInstant } from '@solstice/domain';
import { Money } from '@solstice/money';
import { ACTION_TYPES, asIntentId, type ExecutionAuthority } from '@solstice/permissions';

import { activateCustomer, createTestRuntime, openIntent, NOW } from '../../../services/accounts/src/test-helpers.ts';
import { PRODUCT_DEMAND_USD_GB, SOLSTICE_UK } from '../../../services/accounts/src/catalog.ts';
import type { SimulationRuntime } from '../../../services/accounts/src/runtime.ts';

import { createImmutableApplicationObject } from '../src/application/application-object.ts';
import { asReyBeamEnvelopeDigest, asReyBeamObjectId, asReyBeamObjectKey } from '../src/ids.ts';
import {
  CONTROL_PLANE_FORBIDDEN_CONTENT_KEYS,
  REYBEAM_RESIDENCY_VIOLATION,
  ReyBeamMessagingConsentRegistry,
  ReyBeamMessagingFlow,
  alertContainsForbiddenContent,
  assertSafeReyBeamTelemetryRecord,
  controlPlaneSnapshotHasForbiddenContent,
  createFederatedMessageEnvelope,
  createMessagingAlertSink,
  createMessagingSimulator,
  createRelayDelegation,
  createReyBeamObservabilityBundle,
  createSimReyBeamNotifyAdapter,
  createInMemoryReyBeamNotificationDedupStore,
  deterministicNotificationAlertId,
  domainForSimNode,
  evaluateFederationResidency,
  evaluateReyBeamWave4MessagingReleaseGate,
  forwardFederatedMessage,
  logBlobContainsForbiddenTokens,
  looksLikeUtf8PlaintextPayload,
  raiseMilestoneNotification,
  registerRoutingMetadataOnControlPlane,
  routingMetadataFromEnvelope,
  runReyBeamMessagingConformanceSuite,
  settleOfflineTransferWithObservability,
  SimRelayMesh,
  SimSovereignCellFederation,
  asSimRelayNodeId,
  asSovereignCellId,
  createSovereignCellConfig,
  validateContentExposureAtSite,
  type ReyBeamObservabilityBundle,
  type ReyBeamOfflineTransferSettlementFacts,
  type ReyBeamOfflineTransferSettlementPorts,
  type ReyBeamRecordedExecutionAuthority,
  REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
  REYBEAM_FORBIDDEN_TELEMETRY_KEYS,
} from '../src/index.ts';
import { withDefaultReyBeamOfflinePolicyFacts } from '../src/policy/offline-transfer-limits.ts';

const DEADLINE = asUtcInstant('2026-12-31T23:59:59.000Z');
const STAMP_KEY = 'reybeam-privacy-leak-stamp';
const SENSITIVE_PLAINTEXT = 'rb-privacy-sentinel-plaintext-9f3c2a1b';
const SENSITIVE_MEMO = 'rb-privacy-sentinel-memo-do-not-leak';

function telemetryJson(value: unknown): string {
  return JSON.stringify(value, (_key, field) => (typeof field === 'bigint' ? field.toString() : field));
}

function collectObservabilityBlobs(bundle: ReyBeamObservabilityBundle): string[] {
  const blobs: string[] = [];
  for (const record of bundle.logs.records()) {
    blobs.push(telemetryJson(record));
    assertSafeReyBeamTelemetryRecord(record as Record<string, unknown>, 'logs');
  }
  for (const span of bundle.traces.spans()) {
    blobs.push(telemetryJson(span));
    assertSafeReyBeamTelemetryRecord(span as Record<string, unknown>, 'traces');
  }
  blobs.push(bundle.metrics.prometheusText());
  for (const sample of bundle.metrics.snapshot()) {
    blobs.push(telemetryJson(sample));
    assertSafeReyBeamTelemetryRecord(sample as Record<string, unknown>, 'metrics');
  }
  return blobs;
}

function assertTelemetrySurfacesClean(bundle: ReyBeamObservabilityBundle, forbidden: readonly string[]): void {
  for (const blob of collectObservabilityBlobs(bundle)) {
    assert.equal(
      logBlobContainsForbiddenTokens(blob, forbidden),
      false,
      `forbidden token present in observability surface: ${blob.slice(0, 240)}`,
    );
    for (const key of REYBEAM_FORBIDDEN_TELEMETRY_KEYS) {
      assert.equal(
        blob.includes(`"${key}"`),
        false,
        `forbidden telemetry key ${key} must not appear in observability blob`,
      );
    }
  }
}

function meshRelayByteBlob(mesh: SimRelayMesh): string {
  const parts: string[] = [];
  for (const nodeId of [
    asSimRelayNodeId('node_eu_receiver'),
    asSimRelayNodeId('node_eu_gateway'),
    asSimRelayNodeId('node_us_sender'),
    asSimRelayNodeId('node_us_relay'),
    asSimRelayNodeId('node_us_settler'),
  ]) {
    try {
      parts.push(JSON.stringify(mesh.peekQueue(nodeId)));
      parts.push(JSON.stringify(mesh.peekInbox(nodeId)));
    } catch {
      // node may be absent in smaller fixtures
    }
  }
  return parts.join('\n').toLowerCase();
}

function kernelFactsForRuntime(
  runtime: SimulationRuntime,
  actorId: string,
  amount: Money,
): ReyBeamOfflineTransferSettlementFacts {
  const customer = runtime.customers.get(asCustomerId('cust_sender_privacy'));
  if (!customer) {
    throw new Error('expected sender customer');
  }
  const base = Object.freeze({
    actor: Object.freeze({
      id: actorId,
      capabilities: Object.freeze([REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE]),
    }),
    customer,
    identity: runtime.identity.service.identityFactsFor(actorId),
    jurisdiction: customer.jurisdiction,
    product: PRODUCT_DEMAND_USD_GB,
    legalEntity: SOLSTICE_UK,
    amount,
  });
  return withDefaultReyBeamOfflinePolicyFacts(
    base as Record<string, unknown>,
    amount,
    'dev_privacy_obs',
  ) as ReyBeamOfflineTransferSettlementFacts;
}

function createKernelBackedPorts(runtime: SimulationRuntime): ReyBeamOfflineTransferSettlementPorts {
  return {
    submitOfflineTransferSettlement: ({ intent, facts }) => {
      const scopedPayload = Object.freeze({
        ...intent.payload,
        accountId: asAccountId(intent.payload.sender_account_id),
      });
      const decision = runtime.kernel.submit(
        {
          id: asIntentId(intent.id),
          actionType: intent.actionType,
          payload: scopedPayload,
          idempotencyKey: intent.idempotencyKey,
          actorId: intent.actorId,
          requestedAt: intent.requestedAt,
          purpose: intent.purpose,
        },
        facts as never,
      );
      const authority: ReyBeamRecordedExecutionAuthority | null = decision.executionAuthority
        ? Object.freeze({
            authorityId: decision.executionAuthority.authorityId,
            actionType: decision.executionAuthority.actionType,
            accountId: decision.executionAuthority.accountId,
            intentId: decision.executionAuthority.intentId,
            idempotencyKey: decision.executionAuthority.idempotencyKey,
            amountMinorUnits: decision.executionAuthority.amountMinorUnits,
            amountCurrency: decision.executionAuthority.amountCurrency,
            issuedAt: decision.executionAuthority.issuedAt,
            expiresAt: decision.executionAuthority.expiresAt,
            signature: decision.executionAuthority.signature,
          })
        : null;
      return Object.freeze({
        status: decision.status,
        intentId: decision.intentId,
        actionType: decision.actionType,
        evidenceRecordId: decision.evidenceRecordId,
        executionAuthority: authority,
      });
    },
    verifyExecutionAuthority: ({ authority, intent }) => {
      const verified = runtime.issuer.verify(
        {
          authorityId: authority.authorityId,
          actionType: authority.actionType,
          accountId: authority.accountId,
          intentId: authority.intentId,
          idempotencyKey: authority.idempotencyKey,
          amountMinorUnits: authority.amountMinorUnits,
          amountCurrency: authority.amountCurrency,
          issuedAt: authority.issuedAt,
          expiresAt: authority.expiresAt,
          signature: authority.signature,
        },
        {
          actionType: intent.actionType,
          accountId: intent.payload.sender_account_id,
          intentId: intent.id,
        },
        runtime.clock,
      );
      return verified.ok
        ? Object.freeze({ ok: true as const })
        : Object.freeze({
            ok: false as const,
            code: verified.error.code,
            message: verified.error.message,
          });
    },
    postSettlementJournal: ({ authority, intent, evidenceRecordId }) => {
      const payload = intent.payload;
      const amount = Money.fromMinorUnits(BigInt(payload.transfer_minor_units), payload.transfer_currency);
      const executionAuthority: ExecutionAuthority = Object.freeze({
        authorityId: authority.authorityId,
        actionType: authority.actionType,
        accountId: authority.accountId,
        intentId: authority.intentId,
        idempotencyKey: authority.idempotencyKey,
        amountMinorUnits: authority.amountMinorUnits,
        amountCurrency: authority.amountCurrency,
        issuedAt: authority.issuedAt,
        expiresAt: authority.expiresAt,
        signature: authority.signature,
      });
      const journal = runtime.ledger.postJournal({
        idempotencyKey: authority.idempotencyKey,
        executionAuthority,
        actionType: intent.actionType,
        evidenceRecordId,
        postings: [
          { accountId: asAccountId(payload.sender_account_id), direction: 'DEBIT', amount },
          { accountId: asAccountId(payload.recipient_account_id), direction: 'CREDIT', amount },
        ],
      });
      return Object.freeze({ journalId: journal.id });
    },
  };
}

function privacyCrossCellMesh() {
  const receiver = asSimRelayNodeId('node_eu_receiver');
  const euRelay = asSimRelayNodeId('node_eu_gateway');
  const sender = asSimRelayNodeId('node_us_sender');
  const usRelay = asSimRelayNodeId('node_us_relay');
  const settler = asSimRelayNodeId('node_us_settler');
  const mesh = new SimRelayMesh({
    nodes: [
      {
        node_id: receiver,
        domain: domainForSimNode('EU', 'receiver'),
        operating_partition: 'EU',
        reybeam_participating: true,
        online: true,
        can_settle_when_online: false,
      },
      {
        node_id: euRelay,
        domain: domainForSimNode('EU', 'gateway'),
        operating_partition: 'EU',
        reybeam_participating: true,
        online: true,
        can_settle_when_online: false,
      },
      {
        node_id: sender,
        domain: domainForSimNode('US', 'sender'),
        operating_partition: 'US',
        reybeam_participating: true,
        online: false,
        can_settle_when_online: false,
      },
      {
        node_id: usRelay,
        domain: domainForSimNode('US', 'relay'),
        operating_partition: 'US',
        reybeam_participating: true,
        online: true,
        can_settle_when_online: false,
      },
      {
        node_id: settler,
        domain: domainForSimNode('US', 'settler'),
        operating_partition: 'US',
        reybeam_participating: true,
        online: true,
        can_settle_when_online: true,
      },
    ],
    edges: [
      { from: receiver, to: euRelay },
      { from: euRelay, to: sender },
      { from: sender, to: usRelay },
      { from: usRelay, to: settler },
    ],
  });
  return { mesh, receiver, sender, settler };
}

describe('ReyBeam privacy and leak hardening', () => {
  it('messaging conformance paths never classify plaintext at relay or global plane', async () => {
    const port = createMessagingSimulator({
      adapter_id: 'privacy-messaging-sim',
      recipient_home_cell: 'EU',
      approved_senders: ['sender.alice'],
    });

    const okSend = await port.send({
      message_id: 'msg-privacy-ok',
      sender_ref: 'sender.alice',
      recipient_ref: 'recipient.bob',
      kind: 'text',
      plaintext_body: Uint8Array.from(Buffer.from(SENSITIVE_PLAINTEXT, 'utf8')),
    });
    assert.equal(okSend.ok, true);

    const residencyPort = createMessagingSimulator({
      recipient_home_cell: 'EU',
      processing_cell: 'US',
      approved_senders: ['sender.alice'],
    });
    const residencyReject = await residencyPort.send({
      message_id: 'msg-privacy-residency',
      sender_ref: 'sender.alice',
      recipient_ref: 'recipient.bob',
      kind: 'text',
      plaintext_body: Uint8Array.from(Buffer.from(SENSITIVE_PLAINTEXT, 'utf8')),
    });
    assert.equal(residencyReject.ok, false);

    const strangerReject = await port.send({
      message_id: 'msg-privacy-stranger',
      sender_ref: 'sender.eve',
      recipient_ref: 'recipient.bob',
      kind: 'text',
      plaintext_body: Uint8Array.from(Buffer.from(SENSITIVE_PLAINTEXT, 'utf8')),
    });
    assert.equal(strangerReject.ok, false);

    await port.send({
      message_id: 'msg-privacy-retry',
      sender_ref: 'sender.alice',
      recipient_ref: 'recipient.bob',
      kind: 'text',
      plaintext_body: Uint8Array.from(Buffer.from(SENSITIVE_PLAINTEXT, 'utf8')),
    });

    const suite = await runReyBeamMessagingConformanceSuite(port);
    assert.equal(suite.qualified, true, JSON.stringify(suite.cases));

    for (const kind of port.observedRelayContent()) {
      assert.equal(validateContentExposureAtSite('relay', kind), null);
      assert.notEqual(kind, 'plaintext');
    }
    for (const kind of port.observedGlobalPlaneContent()) {
      assert.equal(validateContentExposureAtSite('global_plane', kind), null);
    }

    const gate = evaluateReyBeamWave4MessagingReleaseGate({
      adapter_metadata: port.metadata,
      outbound_content_samples: [],
      content_observations: [
        ...port.observedRelayContent().map((classified_as) =>
          Object.freeze({
            site: 'relay' as const,
            bytes_observed: Uint8Array.from([0x00]),
            classified_as,
          }),
        ),
        ...port.observedGlobalPlaneContent().map((classified_as) =>
          Object.freeze({
            site: 'global_plane' as const,
            bytes_observed: Uint8Array.from([0x00]),
            classified_as,
          }),
        ),
      ],
      settlement_attempts: [],
      unapproved_sender_delivery_observed: false,
    });
    assert.equal(gate.passed, true, JSON.stringify(gate.violations));
  });

  it('rejects Sovereign Cell residency breaches and blocks control-plane content smuggling', () => {
    const breach = evaluateFederationResidency({
      recipient_home_cell: 'EU',
      processing_cell: 'US',
      destination_plane: 'sovereign_cell_store',
    });
    assert.equal(breach.disposition, 'reject');
    if (breach.disposition === 'reject') {
      assert.equal(breach.reason, REYBEAM_RESIDENCY_VIOLATION);
    }

    const spoofProcessing = evaluateFederationResidency({
      recipient_home_cell: 'EU',
      processing_cell: 'EU',
      destination_plane: 'sovereign_cell_store',
    });
    assert.equal(spoofProcessing.disposition, 'allow');

    const registry = new SimSovereignCellFederation({
      cells: [
        {
          config: createSovereignCellConfig({
            cell_id: 'cell-us-privacy-1',
            jurisdiction_partition: 'US',
            data_residency_zone: 'us-east',
            approved_peer_cells: ['cell-us-privacy-2'],
          }),
          policy: {
            hold_allowed_labels: new Set(['GENERAL']),
            forward_allowed_labels: new Set(['GENERAL']),
          },
        },
        {
          config: createSovereignCellConfig({
            cell_id: 'cell-us-privacy-2',
            jurisdiction_partition: 'US',
            data_residency_zone: 'us-west',
            approved_peer_cells: ['cell-us-privacy-1'],
          }),
          policy: {
            hold_allowed_labels: new Set(['EU_RESIDENT']),
            forward_allowed_labels: new Set(['GENERAL']),
          },
        },
      ],
    });

    const object = createImmutableApplicationObject({
      object_id: asReyBeamObjectId('rbobj:privacy:residency'),
      object_key: asReyBeamObjectKey('privacy|residency'),
      envelope_digest: asReyBeamEnvelopeDigest('b'.repeat(64)),
      economic_terms: Object.freeze({
        transfer: Money.fromMinorUnits(0n, 'USD'),
        memo: SENSITIVE_MEMO,
      }),
      recipient_authority: Object.freeze({
        recipient_ref: 'recipient.privacy',
        authority_digest: 'auth:privacy',
      }),
      lifetime_deadline: DEADLINE,
    });

    const envelope = createFederatedMessageEnvelope({
      application_object: object as never,
      data_residency_label: 'GENERAL',
      source_cell_id: 'cell-us-privacy-1',
      target_cell_id: 'cell-us-privacy-2',
      source_partition: 'US',
      target_partition: 'US',
      delegation: createRelayDelegation({ max_hops: 4, issued_at: NOW, allowed_partitions: ['US'] }),
    });

    const outcome = forwardFederatedMessage(
      registry,
      asSovereignCellId('cell-us-privacy-1'),
      envelope,
      NOW,
    );
    assert.equal(outcome.kind, 'non_delivered');
    if (outcome.kind === 'non_delivered') {
      assert.equal(outcome.reason, 'RESIDENCY_HOLD_FORBIDDEN');
    }

    const planeJson = JSON.stringify(registry.controlPlane);
    assert.equal(planeJson.includes(SENSITIVE_MEMO), false);
    assert.equal(planeJson.includes(SENSITIVE_PLAINTEXT), false);
    assert.equal(controlPlaneSnapshotHasForbiddenContent(registry.controlPlane).length, 0);

    const smuggled = routingMetadataFromEnvelope(envelope, NOW, 'in_flight', 'route:smuggle');
    assert.throws(() => {
      registerRoutingMetadataOnControlPlane(registry.controlPlane, {
        ...smuggled,
        ...(Object.fromEntries([[CONTROL_PLANE_FORBIDDEN_CONTENT_KEYS[0], SENSITIVE_PLAINTEXT]]) as Record<
          string,
          string
        >),
      });
    }, /forbidden content keys/);
  });

  it('device alerts carry only policy-permitted static copy (no body or payment detail)', () => {
    const sim = createSimReyBeamNotifyAdapter();
    const dedup = createInMemoryReyBeamNotificationDedupStore();
    const event = Object.freeze({
      milestone: 'new_message' as const,
      recipient_ref: 'participant:bob',
      correlation_ref: `corr:${SENSITIVE_PLAINTEXT.length}`,
      raised_at: NOW,
    });
    const raised = raiseMilestoneNotification(sim.port, dedup, event, deterministicNotificationAlertId);
    assert.equal(raised.outcome, 'raised');
    if (raised.outcome !== 'raised') {
      return;
    }
    const forbidden = [SENSITIVE_PLAINTEXT, SENSITIVE_MEMO, '420000', 'transfer_minor'];
    assert.equal(alertContainsForbiddenContent(raised.alert, forbidden), false);

    const messagingAlerts = createMessagingAlertSink();
    messagingAlerts.emit({
      kind: 'MONEY_REQUEST_RECEIVED',
      conversation_id: 'conv-privacy',
      object_key: 'thread:conv-privacy|request:1',
      at: NOW,
      local_node_id: asSimRelayNodeId('node_local') as never,
    });
    const alertBlob = JSON.stringify(messagingAlerts.alerts).toLowerCase();
    assert.equal(alertBlob.includes(SENSITIVE_MEMO.toLowerCase()), false);
    assert.equal(alertBlob.includes(SENSITIVE_PLAINTEXT.toLowerCase()), false);
    assert.equal(alertBlob.includes('memo'), false);
  });

  it('money-request federation does not place request memo or plaintext on relay mesh bytes', async () => {
    const runtime = createTestRuntime();
    const { mesh, receiver, sender } = privacyCrossCellMesh();
    const consent = new ReyBeamMessagingConsentRegistry();
    consent.register({
      owner_identity_ref: 'identity:us-sender',
      approved_peer_identity_refs: new Set(['identity:eu-receiver']),
      operating_partition: 'US',
    });
    consent.register({
      owner_identity_ref: 'identity:eu-receiver',
      approved_peer_identity_refs: new Set(['identity:us-sender']),
      operating_partition: 'EU',
    });

    const flow = new ReyBeamMessagingFlow({
      mesh,
      consent,
      alerts: createMessagingAlertSink(),
      now: () => NOW,
      settlementPorts: createKernelBackedPorts(runtime),
      settlementStampKey: STAMP_KEY,
      kernelFacts: (actorId) =>
        kernelFactsForRuntime(runtime, actorId, Money.fromMinorUnits(2_500n, 'USD')),
    });

    const result = await flow.submitMoneyRequest({
      parties: Object.freeze({
        receiver_identity_ref: 'identity:eu-receiver',
        sender_identity_ref: 'identity:us-sender',
        conversation_id: 'conv-privacy-mesh',
        sealing_secret: 'privacy-sealing-secret',
      }),
      nodes: Object.freeze({
        receiver_node: receiver,
        sender_node: sender,
        settlement_node: sender,
        receiver_domain: domainForSimNode('EU', 'receiver'),
        sender_domain: domainForSimNode('US', 'sender'),
        settlement_domain: domainForSimNode('US', 'sender'),
        receiver_partition: 'EU',
        sender_partition: 'US',
      }),
      terms: Object.freeze({
        amount: Money.fromMinorUnits(2_500n, 'USD'),
        memo: SENSITIVE_MEMO,
      }),
      request_id: 'req-privacy-mesh',
      expires_at: DEADLINE,
      federated_allowed_partitions: ['EU', 'US'],
    });
    assert.ok(result.kind === 'federation_queued' || result.kind === 'submitted', result.kind);

    const relayBlob = meshRelayByteBlob(mesh);
    assert.equal(relayBlob.includes(SENSITIVE_MEMO.toLowerCase()), false);
    assert.equal(relayBlob.includes(SENSITIVE_PLAINTEXT.toLowerCase()), false);
    assert.equal(relayBlob.includes('message_body'), false);

    if (result.kind === 'submitted') {
      const sealed = result.request.sealed_payload_b64;
      assert.equal(looksLikeUtf8PlaintextPayload(Uint8Array.from(Buffer.from(sealed, 'base64'))), false);
    }
  });

  it('log-scraping: observability surfaces omit payload body and sensitive fields (success and kernel refusal)', () => {
    const runtime = createTestRuntime();
    activateCustomer(runtime, 'cust_sender_privacy');
    const openedSender = runtime.accountsService.open(
      openIntent({ id: 'open_sender_privacy', accountId: 'acct_sender_privacy', ownerId: 'cust_sender_privacy' }),
    );
    assert.equal(openedSender.outcome, 'OPENED');
    activateCustomer(runtime, 'cust_receiver_privacy');
    runtime.accountsService.open(
      openIntent({ id: 'open_receiver_privacy', accountId: 'acct_receiver_privacy', ownerId: 'cust_receiver_privacy' }),
    );

    const object = createImmutableApplicationObject({
      object_id: asReyBeamObjectId('obj_privacy_obs'),
      object_key: asReyBeamObjectKey('payment:privacy|req:1'),
      envelope_digest: asReyBeamEnvelopeDigest('c'.repeat(64)),
      economic_terms: Object.freeze({
        transfer: Money.fromMinorUnits(99_999n, 'USD'),
        memo: SENSITIVE_MEMO,
      }),
      recipient_authority: Object.freeze({
        recipient_ref: 'identity:receiver-privacy',
        authority_digest: 'auth:privacy',
      }),
      lifetime_deadline: DEADLINE,
    });

    const bundle = createReyBeamObservabilityBundle();
    const forbidden = [SENSITIVE_MEMO, SENSITIVE_PLAINTEXT, object.economic_terms.memo];

    const refusedFacts = kernelFactsForRuntime(runtime, 'operator_1', object.economic_terms.transfer);
    const refused = settleOfflineTransferWithObservability({
      object,
      context: Object.freeze({
        actorId: 'operator_1',
        senderAccountId: 'acct_sender_privacy',
        recipientAccountId: 'acct_receiver_privacy',
        requestedAt: NOW,
      }),
      facts: Object.freeze({
        ...refusedFacts,
        actor: Object.freeze({ id: 'operator_1', capabilities: Object.freeze([]) }),
      }),
      ports: createKernelBackedPorts(runtime),
      stampKey: STAMP_KEY,
      observability: Object.freeze({ bundle, correlationId: 'corr_privacy_refusal', requestId: 'req_privacy_refusal' }),
    });
    assert.equal(refused.result.kind, 'refused');
    assertTelemetrySurfacesClean(bundle, forbidden);

    runtime.money.deposit({
      id: asIntentId('fund_sender_privacy'),
      actionType: ACTION_TYPES.POST_DEPOSIT,
      idempotencyKey: 'fund_sender_privacy',
      actorId: 'operator_1',
      requestedAt: NOW,
      purpose: 'CUSTOMER_FUNDING',
      payload: {
        accountId: asAccountId('acct_sender_privacy'),
        amount: Money.fromMinorUnits(200_000n, 'USD'),
      },
    });

    const bundleSettled = createReyBeamObservabilityBundle();
    const settled = settleOfflineTransferWithObservability({
      object,
      context: Object.freeze({
        actorId: 'operator_1',
        senderAccountId: 'acct_sender_privacy',
        recipientAccountId: 'acct_receiver_privacy',
        requestedAt: NOW,
      }),
      facts: kernelFactsForRuntime(runtime, 'operator_1', object.economic_terms.transfer),
      ports: createKernelBackedPorts(runtime),
      stampKey: STAMP_KEY,
      observability: Object.freeze({
        bundle: bundleSettled,
        correlationId: 'corr_privacy_settled',
        requestId: 'req_privacy_settled',
      }),
    });
    assert.equal(settled.result.kind, 'settled');
    assertTelemetrySurfacesClean(bundleSettled, forbidden);

    const retryBundle = createReyBeamObservabilityBundle();
    const idempotencyKey = `retry:${object.object_key}`;
    settleOfflineTransferWithObservability({
      object,
      context: Object.freeze({
        actorId: 'operator_1',
        senderAccountId: 'acct_sender_privacy',
        recipientAccountId: 'acct_receiver_privacy',
        requestedAt: NOW,
        idempotencyKey,
      }),
      facts: kernelFactsForRuntime(runtime, 'operator_1', object.economic_terms.transfer),
      ports: createKernelBackedPorts(runtime),
      stampKey: STAMP_KEY,
      observability: Object.freeze({
        bundle: retryBundle,
        correlationId: 'corr_privacy_retry',
        requestId: 'req_privacy_retry',
      }),
    });
    settleOfflineTransferWithObservability({
      object,
      context: Object.freeze({
        actorId: 'operator_1',
        senderAccountId: 'acct_sender_privacy',
        recipientAccountId: 'acct_receiver_privacy',
        requestedAt: NOW,
        idempotencyKey,
      }),
      facts: kernelFactsForRuntime(runtime, 'operator_1', object.economic_terms.transfer),
      ports: createKernelBackedPorts(runtime),
      stampKey: STAMP_KEY,
      observability: Object.freeze({
        bundle: retryBundle,
        correlationId: 'corr_privacy_retry',
        requestId: 'req_privacy_retry',
      }),
    });
    assertTelemetrySurfacesClean(retryBundle, forbidden);
  });

  it('consent residency gate cannot be bypassed with mismatched delivery partition', () => {
    const consent = new ReyBeamMessagingConsentRegistry();
    consent.register({
      owner_identity_ref: 'identity:resident',
      approved_peer_identity_refs: new Set(['identity:peer']),
      operating_partition: 'EU',
    });
    const violation = consent.assertResidency({
      recipient_identity_ref: 'identity:resident',
      delivery_partition: 'US',
    });
    assert.equal(violation.ok, false);
    if (!violation.ok) {
      assert.equal(violation.code, 'RESIDENCY_VIOLATION');
      assert.equal(violation.message.includes('US'), true);
      assert.equal(violation.message.includes(SENSITIVE_MEMO), false);
    }
  });
});