/**
 * P9.7 civic and SkyRey event streams (AsyncAPI: api/sunrey-civic-events-v1.asyncapi.yaml).
 *
 * Streams are convenience projections; canonical state stays the anchored record. Every event is a
 * P9.1 envelope (cip.api_envelope.v1) whose data carries {eventId, channel, eventVersion, sequence,
 * payload}. Verifier-level events do not exist; epoch events carry counts only, released through the
 * Wave 7 discrete-Laplace path when they describe verifier activity. No measure-result channel exists
 * while PUBLICATION_ENABLED is false.
 */

import type { UtcInstant } from '@solstice/domain';

import { encodeString, encodeU64 } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../../codec/hash.ts';
import { canonicalizeCegUtcInstant } from '../../graph/canonical-instant.ts';
import type { SkyreyTradingProfile } from '../../policy/facts.ts';
import { buildCipApiEnvelope, type CipApiDataState, type CipApiEnvelope, type CipApiEnvelopeLabel } from '../envelope.ts';
import { assertI3Clean, scanPublicCivicJson } from '../i3-scan.ts';

export const CIVIC_EVENT_VERSION = 'v1' as const;
export const CIVIC_EVENT_ID_DOMAIN = 'sunrey/civic/api_envelope/v1' as const;

export const CIVIC_EVENT_CHANNELS = Object.freeze([
  'civicEvidenceBatchAnchored',
  'civicClaimProposed',
  'civicClaimStatusChanged',
  'civicRebuttalFiled',
  'civicChallengeFiled',
  'verificationEpochOpened',
  'verificationEpochClosed',
  'verificationEpochRootAnchored',
  'skyreyEpochEmitted',
  'skyreySettlementRootAnchored',
  'skyreyVoucherRedeemed',
  'measureBoardDecisionAnchored',
  'measureLensVersionAnchored',
] as const);

export type CivicEventChannel = (typeof CIVIC_EVENT_CHANNELS)[number];

/**
 * Local mirror of measures/board PUBLICATION_ENABLED. src/api is score-blind (CIP I1) and may not import
 * src/measures, so the flag is restated here; tests/wave9-event-streams.test.ts asserts the two agree.
 */
export const CIVIC_EVENT_MEASURE_CHANNELS_ENABLED = false as const;

/** Channels that only exist once measures are published (never emitted while PUBLICATION_ENABLED is false). */
export const CIVIC_MEASURE_RESULT_CHANNELS = Object.freeze(['measureResultPublished'] as const);

const SKYREY_CHANNELS: ReadonlySet<CivicEventChannel> = new Set([
  'skyreyEpochEmitted',
  'skyreySettlementRootAnchored',
  'skyreyVoucherRedeemed',
]);

export type CivicEventData = Readonly<{
  readonly eventId: string;
  readonly channel: CivicEventChannel;
  readonly eventVersion: typeof CIVIC_EVENT_VERSION;
  readonly sequence: string;
  readonly payload: Readonly<Record<string, unknown>>;
}>;

export type CivicEvent = CipApiEnvelope<CivicEventData>;

export type CivicCanonicalRecordEvent = Readonly<{
  readonly channel: CivicEventChannel;
  readonly recordedAtUtc: string;
  /** Public fields only; scanned for I3 linkage before append. */
  readonly payload: Readonly<Record<string, unknown>>;
  readonly anchorRefs?: readonly Readonly<{ readonly txId: string; readonly batchRoot?: string }>[];
}>;

export type CivicEventLogOptions = Readonly<{
  readonly dataState: Extract<CipApiDataState, 'SIMULATION_FIXTURE' | 'TESTNET'>;
  readonly networkState: SkyreyTradingProfile;
}>;

function eventIdFor(channel: string, sequence: bigint, recordedAt: string, payloadJson: string): string {
  const payload = Buffer.concat([
    encodeString('cip.event'),
    encodeString(channel),
    encodeU64(sequence),
    encodeString(recordedAt),
    encodeString(payloadJson),
  ]);
  return civicDomainDigest(CIVIC_EVENT_ID_DOMAIN, payload);
}

function stableJson(value: unknown): string {
  return JSON.stringify(value, (_k, v) => {
    if (typeof v === 'bigint') {
      return v.toString(10);
    }
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      return Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
    }
    return v;
  });
}

/** Append-only, sequence-numbered event log projected from canonical records. */
export class CivicEventLog {
  private readonly events: CivicEvent[] = [];
  private readonly options: CivicEventLogOptions;

  constructor(options: CivicEventLogOptions) {
    this.options = options;
  }

  append(record: CivicCanonicalRecordEvent): CivicEvent {
    if (!(CIVIC_EVENT_CHANNELS as readonly string[]).includes(record.channel)) {
      throw new TypeError(`unknown civic event channel ${record.channel}`);
    }
    if ((CIVIC_MEASURE_RESULT_CHANNELS as readonly string[]).includes(record.channel) && !CIVIC_EVENT_MEASURE_CHANNELS_ENABLED) {
      throw new TypeError('measure-result events do not exist while PUBLICATION_ENABLED is false');
    }
    scanPublicCivicJson(record.payload, 'payload.data');
    assertI3Clean(record.payload);
    const sequence = BigInt(this.events.length + 1);
    const recordedAt = canonicalizeCegUtcInstant(record.recordedAtUtc);
    const payloadJson = stableJson(record.payload);
    const labels: CipApiEnvelopeLabel[] = SKYREY_CHANNELS.has(record.channel) ? ['NON_PRODUCTION_TEST_COINS'] : [];
    const envelope = buildCipApiEnvelope<CivicEventData>({
      data: Object.freeze({
        eventId: eventIdFor(record.channel, sequence, recordedAt, payloadJson),
        channel: record.channel,
        eventVersion: CIVIC_EVENT_VERSION,
        sequence: sequence.toString(10),
        payload: Object.freeze(JSON.parse(payloadJson) as Record<string, unknown>),
      }),
      dataState: this.options.dataState,
      networkState: SKYREY_CHANNELS.has(record.channel) ? this.options.networkState : 'NOT_APPLICABLE',
      asOf: recordedAt,
      mode: 'asPublished',
      provenance: Object.freeze({
        anchorRefs: Object.freeze((record.anchorRefs ?? []).map((r) => Object.freeze({ ...r }))),
        parameterSetVersions: Object.freeze([]),
      }),
      labels: Object.freeze(labels),
    });
    this.events.push(envelope);
    return envelope;
  }

  get size(): number {
    return this.events.length;
  }

  /** Events with sequence > fromSequence, optionally filtered by channel, in order. */
  replay(input: { readonly fromSequence?: bigint; readonly channels?: readonly CivicEventChannel[] } = {}): readonly CivicEvent[] {
    const from = input.fromSequence ?? 0n;
    const channels = input.channels && input.channels.length > 0 ? new Set(input.channels) : null;
    return Object.freeze(
      this.events.filter((e) => BigInt(e.data.sequence) > from && (channels === null || channels.has(e.data.channel))),
    );
  }
}

export function parseCivicEventChannels(raw: string | undefined): readonly CivicEventChannel[] | 'INVALID' {
  if (raw === undefined || raw.length === 0) {
    return Object.freeze([]);
  }
  // Size limits are checked before splitting so a huge list never allocates.
  if (raw.length > 512) {
    return 'INVALID';
  }
  const out: CivicEventChannel[] = [];
  const parts = raw.split(',');
  if (parts.length > 16) {
    return 'INVALID';
  }
  for (const part of parts) {
    const name = part.trim();
    if (!(CIVIC_EVENT_CHANNELS as readonly string[]).includes(name)) {
      return 'INVALID';
    }
    out.push(name as CivicEventChannel);
  }
  return Object.freeze(out);
}

/** Resume point from `Last-Event-ID` (sequence) or `?fromSequence=`; header wins when both are set. */
export function resolveCivicEventResume(input: {
  readonly lastEventId?: string;
  readonly fromSequence?: string;
}): bigint | 'INVALID' {
  const raw = input.lastEventId ?? input.fromSequence;
  if (raw === undefined || raw.length === 0) {
    return 0n;
  }
  if (!/^\d{1,18}$/.test(raw)) {
    return 'INVALID';
  }
  return BigInt(raw);
}

/** Server-Sent Events framing: `id` is the sequence so clients resume with Last-Event-ID. */
export function formatCivicEventsSse(events: readonly CivicEvent[]): string {
  return events
    .map((e) => `id: ${e.data.sequence}\nevent: ${e.data.channel}\ndata: ${JSON.stringify(e)}\n\n`)
    .join('');
}

/** Replay deeper than this many events behind the head requires the civic:stream scope. */
export const CIVIC_EVENT_PUBLIC_REPLAY_WINDOW = 1_000;

export function civicEventReplayNeedsStreamScope(log: CivicEventLog, fromSequence: bigint): boolean {
  return BigInt(log.size) - fromSequence > BigInt(CIVIC_EVENT_PUBLIC_REPLAY_WINDOW);
}

export type CivicEventFixtureTimes = Readonly<{ readonly at: (offsetMinutes: number) => UtcInstant }>;
