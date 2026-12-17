import type { UtcInstant } from '@solstice/domain';

import type { ReyBeamApplicationObject } from '../object/reybeam-object.ts';
import { createRelayDelegation, partitionHopAllowed, type RelayDelegation } from '../transport/relay-delegation.ts';

/** Wave 4 — cross-cell messaging federation (simulation; domain-only). */
export const REYBEAM_MESSAGING_FEDERATION_WAVE = 4 as const;

export type SovereignCellId = string & { readonly __reybeamSovereignCellId: unique symbol };

export function asSovereignCellId(value: string): SovereignCellId {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new TypeError('SovereignCellId is required');
  }
  return trimmed as SovereignCellId;
}

export type SovereignCellConfig = Readonly<{
  readonly cell_id: SovereignCellId;
  readonly jurisdiction_partition: string;
  readonly data_residency_zone: string;
  readonly reybeam_participating: boolean;
  readonly approved_peer_cells: readonly SovereignCellId[];
}>;

export function createSovereignCellConfig(input: {
  cell_id: string;
  jurisdiction_partition: string;
  data_residency_zone: string;
  reybeam_participating?: boolean;
  approved_peer_cells?: readonly string[];
}): SovereignCellConfig {
  const peers = Object.freeze(
    (input.approved_peer_cells ?? []).map((id) => asSovereignCellId(id)),
  );
  return Object.freeze({
    cell_id: asSovereignCellId(input.cell_id),
    jurisdiction_partition: input.jurisdiction_partition,
    data_residency_zone: input.data_residency_zone,
    reybeam_participating: input.reybeam_participating ?? true,
    approved_peer_cells: peers,
  });
}

/**
 * Cell-scoped data residency policy. Holding applies to inbox persistence;
 * forward transit applies while a cell relays toward a peer.
 */
export type DataResidencyPolicy = Readonly<{
  readonly hold_allowed_labels: ReadonlySet<string>;
  readonly forward_allowed_labels: ReadonlySet<string>;
}>;

export function evaluateResidencyHold(policy: DataResidencyPolicy, dataResidencyLabel: string): boolean {
  return policy.hold_allowed_labels.has(dataResidencyLabel);
}

export function evaluateResidencyForwardTransit(
  policy: DataResidencyPolicy,
  dataResidencyLabel: string,
): boolean {
  return policy.forward_allowed_labels.has(dataResidencyLabel);
}

export type FederatedMessageEnvelope = Readonly<{
  readonly application_object: ReyBeamApplicationObject;
  readonly data_residency_label: string;
  readonly source_cell_id: SovereignCellId;
  readonly target_cell_id: SovereignCellId;
  readonly source_partition: string;
  readonly target_partition: string;
  readonly delegation: RelayDelegation;
}>;

export function createFederatedMessageEnvelope(input: {
  application_object: ReyBeamApplicationObject;
  data_residency_label: string;
  source_cell_id: string;
  target_cell_id: string;
  source_partition: string;
  target_partition: string;
  delegation?: RelayDelegation;
  delegation_input?: Parameters<typeof createRelayDelegation>[0];
}): FederatedMessageEnvelope {
  const delegation =
    input.delegation ??
    createRelayDelegation(
      input.delegation_input ?? {
        max_hops: 8,
        issued_at: input.application_object.createdTime,
        allowed_partitions: [],
      },
    );
  return Object.freeze({
    application_object: input.application_object,
    data_residency_label: input.data_residency_label,
    source_cell_id: asSovereignCellId(input.source_cell_id),
    target_cell_id: asSovereignCellId(input.target_cell_id),
    source_partition: input.source_partition,
    target_partition: input.target_partition,
    delegation,
  });
}

/** Routing metadata only — the global control plane never carries ciphertext or plaintext. */
export type GlobalControlPlaneRoutingMetadata = Readonly<{
  readonly routing_id: string;
  readonly message_object_id: string;
  readonly envelope_digest_ref: string;
  readonly source_cell_id: SovereignCellId;
  readonly target_cell_id: SovereignCellId;
  readonly source_partition: string;
  readonly target_partition: string;
  readonly data_residency_label: string;
  readonly disposition_hint: 'in_flight' | 'queued' | 'delivered';
  readonly recorded_at: UtcInstant;
}>;

export const CONTROL_PLANE_FORBIDDEN_CONTENT_KEYS = Object.freeze([
  'sealed_payload',
  'sealedPayload',
  'sealed_ciphertext',
  'ciphertext',
  'plaintext',
  'payload',
  'content',
  'message_body',
  'messageBody',
  'body',
] as const);

export type GlobalControlPlaneRegistry = {
  readonly records: GlobalControlPlaneRoutingMetadata[];
};

export function routingMetadataFromEnvelope(
  envelope: FederatedMessageEnvelope,
  recordedAt: UtcInstant,
  dispositionHint: GlobalControlPlaneRoutingMetadata['disposition_hint'],
  routingId: string,
): GlobalControlPlaneRoutingMetadata {
  return Object.freeze({
    routing_id: routingId,
    message_object_id: envelope.application_object.objectId,
    envelope_digest_ref: envelope.application_object.sealedPayloadHash,
    source_cell_id: envelope.source_cell_id,
    target_cell_id: envelope.target_cell_id,
    source_partition: envelope.source_partition,
    target_partition: envelope.target_partition,
    data_residency_label: envelope.data_residency_label,
    disposition_hint: dispositionHint,
    recorded_at: recordedAt,
  });
}

function deepScanForForbiddenKeys(value: unknown, path: string, out: string[]): void {
  if (value === null || value === undefined) {
    return;
  }
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      deepScanForForbiddenKeys(value[index], `${path}[${index}]`, out);
    }
    return;
  }
  if (typeof value === 'object') {
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (CONTROL_PLANE_FORBIDDEN_CONTENT_KEYS.includes(key as (typeof CONTROL_PLANE_FORBIDDEN_CONTENT_KEYS)[number])) {
        out.push(`${path}.${key}`);
      }
      deepScanForForbiddenKeys(nested, `${path}.${key}`, out);
    }
  }
}

export function controlPlaneSnapshotHasForbiddenContent(
  plane: GlobalControlPlaneRegistry,
): readonly string[] {
  const hits: string[] = [];
  for (let index = 0; index < plane.records.length; index += 1) {
    deepScanForForbiddenKeys(plane.records[index], `records[${index}]`, hits);
  }
  return Object.freeze(hits);
}

export function registerRoutingMetadataOnControlPlane(
  plane: GlobalControlPlaneRegistry,
  record: GlobalControlPlaneRoutingMetadata,
): void {
  const violations = controlPlaneSnapshotHasForbiddenContent({ records: [record] });
  if (violations.length > 0) {
    throw new Error(`control plane routing record carries forbidden content keys: ${violations.join(', ')}`);
  }
  plane.records.push(record);
}

export type FederationQueueReason =
  | 'INTERNATIONAL_PARTITION_QUEUED'
  | 'PEER_NOT_CONNECTED'
  | 'RESIDENCY_TRANSIT_QUEUED';

export type FederationNonDeliveryReason =
  | 'NON_PARTICIPATING_CELL'
  | 'RESIDENCY_HOLD_FORBIDDEN'
  | 'TARGET_NOT_CONFIGURED';

export type FederationDeliveryState =
  | Readonly<{
      readonly kind: 'delivered';
      readonly to_cell: SovereignCellId;
      readonly envelope: FederatedMessageEnvelope;
    }>
  | Readonly<{
      readonly kind: 'queued';
      readonly holder_cell: SovereignCellId;
      readonly reason: FederationQueueReason;
    }>
  | Readonly<{
      readonly kind: 'non_delivered';
      readonly reason: FederationNonDeliveryReason;
    }>;

type CellRuntime = Readonly<{
  config: SovereignCellConfig;
  policy: DataResidencyPolicy;
  inbox: FederatedMessageEnvelope[];
  outboundQueue: FederatedMessageEnvelope[];
}>;

export type SimSovereignCellFederationConfig = Readonly<{
  readonly cells: readonly Readonly<{
    readonly config: SovereignCellConfig;
    readonly policy: DataResidencyPolicy;
  }>[];
}>;

function freezePolicy(policy: DataResidencyPolicy): DataResidencyPolicy {
  return Object.freeze({
    hold_allowed_labels: policy.hold_allowed_labels,
    forward_allowed_labels: policy.forward_allowed_labels,
  });
}

export class SimSovereignCellFederation {
  readonly #cells = new Map<SovereignCellId, CellRuntime>();
  readonly controlPlane: GlobalControlPlaneRegistry = { records: [] };

  constructor(config: SimSovereignCellFederationConfig) {
    for (const entry of config.cells) {
      this.#cells.set(entry.config.cell_id, {
        config: entry.config,
        policy: freezePolicy(entry.policy),
        inbox: [],
        outboundQueue: [],
      });
    }
  }

  getCellConfig(cellId: SovereignCellId): SovereignCellConfig | undefined {
    return this.#cells.get(cellId)?.config;
  }

  peekInbox(cellId: SovereignCellId): readonly FederatedMessageEnvelope[] {
    return this.#require(cellId).inbox;
  }

  peekOutboundQueue(cellId: SovereignCellId): readonly FederatedMessageEnvelope[] {
    return this.#require(cellId).outboundQueue;
  }

  forward(fromCellId: SovereignCellId, envelope: FederatedMessageEnvelope, now: UtcInstant): FederationDeliveryState {
    return forwardFederatedMessage(this, fromCellId, envelope, now);
  }

  tryCellRuntime(cellId: SovereignCellId): CellRuntime | undefined {
    return this.#cells.get(cellId);
  }

  #require(cellId: SovereignCellId): CellRuntime {
    const runtime = this.#cells.get(cellId);
    if (runtime === undefined) {
      throw new TypeError(`unknown sovereign cell ${String(cellId)}`);
    }
    return runtime;
  }
}

function peerLinkApproved(source: SovereignCellConfig, target: SovereignCellId): boolean {
  return source.approved_peer_cells.includes(target);
}

export function forwardFederatedMessage(
  federation: SimSovereignCellFederation,
  fromCellId: SovereignCellId,
  envelope: FederatedMessageEnvelope,
  now: UtcInstant,
): FederationDeliveryState {
  const source = federation.tryCellRuntime(fromCellId);
  if (source === undefined) {
    throw new TypeError(`unknown sovereign cell ${String(fromCellId)}`);
  }
  if (!source.config.reybeam_participating) {
    return { kind: 'non_delivered', reason: 'NON_PARTICIPATING_CELL' };
  }

  if (!evaluateResidencyForwardTransit(source.policy, envelope.data_residency_label)) {
    source.outboundQueue.push(envelope);
    registerRoutingMetadataOnControlPlane(
      federation.controlPlane,
      routingMetadataFromEnvelope(envelope, now, 'queued', `route:${envelope.application_object.objectId}:transit`),
    );
    return { kind: 'queued', holder_cell: fromCellId, reason: 'RESIDENCY_TRANSIT_QUEUED' };
  }

  const targetRuntime = federation.tryCellRuntime(envelope.target_cell_id);
  if (targetRuntime === undefined) {
    return { kind: 'non_delivered', reason: 'TARGET_NOT_CONFIGURED' };
  }
  if (!targetRuntime.config.reybeam_participating) {
    return { kind: 'non_delivered', reason: 'NON_PARTICIPATING_CELL' };
  }

  const partitionReachable = partitionHopAllowed(
    envelope.delegation,
    envelope.source_partition,
    envelope.target_partition,
  );
  if (!partitionReachable) {
    source.outboundQueue.push(envelope);
    registerRoutingMetadataOnControlPlane(
      federation.controlPlane,
      routingMetadataFromEnvelope(
        envelope,
        now,
        'queued',
        `route:${envelope.application_object.objectId}:partition`,
      ),
    );
    return { kind: 'queued', holder_cell: fromCellId, reason: 'INTERNATIONAL_PARTITION_QUEUED' };
  }

  if (!evaluateResidencyHold(targetRuntime.policy, envelope.data_residency_label)) {
    return { kind: 'non_delivered', reason: 'RESIDENCY_HOLD_FORBIDDEN' };
  }

  if (!peerLinkApproved(source.config, envelope.target_cell_id)) {
    source.outboundQueue.push(envelope);
    registerRoutingMetadataOnControlPlane(
      federation.controlPlane,
      routingMetadataFromEnvelope(envelope, now, 'queued', `route:${envelope.application_object.objectId}:peer`),
    );
    return { kind: 'queued', holder_cell: fromCellId, reason: 'PEER_NOT_CONNECTED' };
  }

  registerRoutingMetadataOnControlPlane(
    federation.controlPlane,
    routingMetadataFromEnvelope(envelope, now, 'delivered', `route:${envelope.application_object.objectId}:delivered`),
  );
  targetRuntime.inbox.push(envelope);
  return { kind: 'delivered', to_cell: envelope.target_cell_id, envelope };
}