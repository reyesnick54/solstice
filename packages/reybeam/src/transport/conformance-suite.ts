import { asUtcInstant } from '@solstice/domain';

import {
  asReyBeamBundleId,
  asReyBeamDomain,
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamTransportProfile,
} from '../ids.ts';
import type { ReyBeamBorrowedLinkTransportPort } from './port.ts';
import type { TransportWireFrame } from './frame.ts';
import { encodeTransportWireFrame, framesShareObjectIdentity } from './frame.ts';
import { fragmentTransportObject, reassembleTransportFragments } from './fragmentation.ts';
import { evaluateBorrowedLinkRelayPolicy, type ReyBeamRelayDelegation } from './relay.ts';
import {
  advanceTransportReceiptScope,
  assertMonotonicTransportScopeAdvance,
  nextTransportReceiptScope,
} from './scope-advancement.ts';

export const REYBEAM_TRANSPORT_CONFORMANCE_QUALIFIED = 'reybeam.transport.conformance/qualified/v1' as const;

export type TransportConformanceCaseId =
  | 'ADAPTER_CONTRACT'
  | 'FRAME_ENCODING'
  | 'FRAGMENTATION_INTEGRITY'
  | 'RELAY_POLICY'
  | 'SCOPE_ADVANCEMENT';

export type TransportConformanceCaseResult = Readonly<{
  readonly case_id: TransportConformanceCaseId;
  readonly passed: boolean;
  readonly detail?: string;
}>;

export type TransportConformanceSuiteResult = Readonly<{
  readonly marker: typeof REYBEAM_TRANSPORT_CONFORMANCE_QUALIFIED;
  readonly adapter_id: string;
  readonly qualified: boolean;
  readonly cases: readonly TransportConformanceCaseResult[];
}>;

const FIXTURE_NOW = asUtcInstant('2026-12-17T12:00:00.000Z');
const FIXTURE_DIGEST = asReyBeamEnvelopeDigest(
  'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3',
);

function caseResult(
  case_id: TransportConformanceCaseId,
  passed: boolean,
  detail?: string,
): TransportConformanceCaseResult {
  if (detail === undefined) {
    return Object.freeze({ case_id, passed });
  }
  return Object.freeze({ case_id, passed, detail });
}

function buildFixtureFrame(overrides: Partial<TransportWireFrame> = {}): TransportWireFrame {
  const base: TransportWireFrame = Object.freeze({
    schema_version: 1,
    frame_id: '',
    bundle_id: asReyBeamBundleId('bundle:conformance'),
    object_id: asReyBeamObjectId('rbobj:conformance:0001'),
    envelope_digest: FIXTURE_DIGEST,
    fragment_index: 0,
    fragment_total: 1,
    hop_remaining: 2,
    ingress_domain: asReyBeamDomain('device.alice.offline'),
    egress_domain: asReyBeamDomain('device.bob.offline'),
    relay_node_domain: asReyBeamDomain('device.alice.offline'),
    selected_profile: asReyBeamTransportProfile('ble-sim-v0'),
    transport_scope: 'LOCAL_QUEUED',
    observed_at: FIXTURE_NOW,
    payload: Uint8Array.from(Buffer.from('fixture-payload', 'utf8')),
    ...overrides,
  });
  const encoded = encodeTransportWireFrame(base);
  return Object.freeze({ ...base, frame_id: encoded.frame_id });
}

function checkAdapterContract(port: ReyBeamBorrowedLinkTransportPort): TransportConformanceCaseResult {
  const meta = port.metadata;
  if (meta.simulation_only !== true) {
    return caseResult('ADAPTER_CONTRACT', false, 'simulation_only must be true');
  }
  if (meta.live_dependency_reachable) {
    return caseResult('ADAPTER_CONTRACT', false, 'live_dependency_reachable must be false');
  }
  if (meta.kind !== 'SIMULATION') {
    return caseResult('ADAPTER_CONTRACT', false, 'adapter kind must be SIMULATION');
  }
  return caseResult('ADAPTER_CONTRACT', true);
}

async function checkFrameEncoding(port: ReyBeamBorrowedLinkTransportPort): Promise<TransportConformanceCaseResult> {
  const frame = buildFixtureFrame();
  const encoded = encodeTransportWireFrame(frame);
  if (encoded.frame_id !== frame.frame_id) {
    return caseResult('FRAME_ENCODING', false, 'frame_id must match encoded digest');
  }
  const outcome = await port.transmit(frame);
  if (!outcome.ok) {
    return caseResult('FRAME_ENCODING', false, outcome.code);
  }
  return caseResult('FRAME_ENCODING', true);
}

function checkFragmentationIntegrity(): TransportConformanceCaseResult {
  const payload = Uint8Array.from(Buffer.alloc(512, 0xab));
  const digest = FIXTURE_DIGEST;
  const set = fragmentTransportObject(
    {
      bundle_id: asReyBeamBundleId('bundle:frag'),
      object_id: asReyBeamObjectId('rbobj:frag:0001'),
      envelope_digest: digest,
      payload,
      max_fragment_payload_bytes: 180,
    },
    {
      hop_remaining: 1,
      ingress_domain: asReyBeamDomain('device.alice.offline'),
      egress_domain: asReyBeamDomain('device.bob.offline'),
      relay_node_domain: asReyBeamDomain('relay.mesh'),
      selected_profile: asReyBeamTransportProfile('ble-sim-v0'),
      transport_scope: 'LOCAL_QUEUED',
      observed_at: FIXTURE_NOW,
    },
  );
  if (set.frames.length < 2) {
    return caseResult('FRAGMENTATION_INTEGRITY', false, 'expected multi-frame fragmentation');
  }
  for (const frame of set.frames) {
    if (frame.envelope_digest !== digest) {
      return caseResult('FRAGMENTATION_INTEGRITY', false, 'fragment altered envelope_digest');
    }
  }
  const reassembled = reassembleTransportFragments(set.frames);
  if (!reassembled.ok) {
    return caseResult('FRAGMENTATION_INTEGRITY', false, reassembled.failure.code);
  }
  if (reassembled.envelope_digest !== digest) {
    return caseResult('FRAGMENTATION_INTEGRITY', false, 'reassembly changed envelope_digest');
  }
  if (Buffer.compare(Buffer.from(reassembled.payload), Buffer.from(payload)) !== 0) {
    return caseResult('FRAGMENTATION_INTEGRITY', false, 'reassembly payload mismatch');
  }
  if (!framesShareObjectIdentity(set.frames[0]!, set.frames[set.frames.length - 1]!)) {
    return caseResult('FRAGMENTATION_INTEGRITY', false, 'fragment object identity diverged');
  }
  return caseResult('FRAGMENTATION_INTEGRITY', true);
}

function checkRelayPolicy(): TransportConformanceCaseResult {
  const frame = buildFixtureFrame({ hop_remaining: 1 });
  const delegation: ReyBeamRelayDelegation = Object.freeze({
    hop_limit: 2,
    authorized_relay_domains: Object.freeze([asReyBeamDomain('relay.mesh')]),
  });
  const nonParticipant = evaluateBorrowedLinkRelayPolicy(
    {
      domain: asReyBeamDomain('relay.mesh'),
      reybeam_participant: false,
      relay_authorized: true,
    },
    frame,
    delegation,
  );
  if (nonParticipant.allowed) {
    return caseResult('RELAY_POLICY', false, 'non-participant relay must be refused');
  }
  const hopExceeded = evaluateBorrowedLinkRelayPolicy(
    {
      domain: asReyBeamDomain('relay.mesh'),
      reybeam_participant: true,
      relay_authorized: true,
    },
    buildFixtureFrame({ hop_remaining: 0 }),
    delegation,
  );
  if (hopExceeded.allowed) {
    return caseResult('RELAY_POLICY', false, 'hop limit must be enforced');
  }
  const allowed = evaluateBorrowedLinkRelayPolicy(
    {
      domain: asReyBeamDomain('relay.mesh'),
      reybeam_participant: true,
      relay_authorized: true,
    },
    frame,
    delegation,
  );
  if (!allowed.allowed || allowed.hop_remaining_after !== 0) {
    return caseResult('RELAY_POLICY', false, 'authorized participant relay failed');
  }
  return caseResult('RELAY_POLICY', true);
}

function checkScopeAdvancement(): TransportConformanceCaseResult {
  const first = advanceTransportReceiptScope('LOCAL_QUEUED');
  if (!first.ok || first.to !== 'RELAY_STORED') {
    return caseResult('SCOPE_ADVANCEMENT', false, 'LOCAL_QUEUED must advance to RELAY_STORED');
  }
  const second = advanceTransportReceiptScope('RELAY_STORED');
  if (!second.ok || second.to !== 'CLOUD_STORED') {
    return caseResult('SCOPE_ADVANCEMENT', false, 'RELAY_STORED must advance to CLOUD_STORED');
  }
  const terminal = nextTransportReceiptScope('CLOUD_STORED');
  if (terminal !== null) {
    return caseResult('SCOPE_ADVANCEMENT', false, 'CLOUD_STORED must be terminal for transport progression');
  }
  const monotonic = assertMonotonicTransportScopeAdvance('LOCAL_QUEUED', 'CLOUD_STORED');
  if (!monotonic.ok) {
    return caseResult('SCOPE_ADVANCEMENT', false, monotonic.code);
  }
  const downgrade = assertMonotonicTransportScopeAdvance('CLOUD_STORED', 'RELAY_STORED');
  if (downgrade.ok) {
    return caseResult('SCOPE_ADVANCEMENT', false, 'transport scope downgrade must be refused');
  }
  return caseResult('SCOPE_ADVANCEMENT', true);
}

/**
 * Runs transport adapter conformance cases. Any adapter that fails a case is not qualified.
 */
export async function runReyBeamBorrowedLinkTransportConformanceSuite(
  port: ReyBeamBorrowedLinkTransportPort,
): Promise<TransportConformanceSuiteResult> {
  const cases: TransportConformanceCaseResult[] = [
    checkAdapterContract(port),
    await checkFrameEncoding(port),
    checkFragmentationIntegrity(),
    checkRelayPolicy(),
    checkScopeAdvancement(),
  ];
  const qualified = cases.every((row) => row.passed);
  return Object.freeze({
    marker: REYBEAM_TRANSPORT_CONFORMANCE_QUALIFIED,
    adapter_id: port.metadata.adapter_id,
    qualified,
    cases: Object.freeze(cases),
  });
}