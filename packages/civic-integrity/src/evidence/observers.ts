/**
 * Independent observer cells for source absence / alteration (Wave 4 F4).
 *
 * A removal or edit of an official source becomes a Civic Evidence Graph fact
 * only when at least `minCells` registered cells run by distinct operators
 * independently fetch the source and sign the same (kind, observedDigest)
 * inside the corroboration window. Disagreement is recorded as DISPUTED with
 * every attestation. Timeouts, 5xx and network errors are UNAVAILABLE and
 * never count. Signing uses the repo's CryptoPolicy suite
 * (`@solstice/security`, suite `sunrey-ed25519-v1`); no custom cryptography.
 */

import {
  createDefaultCryptoSuiteRegistry,
  createSecurityProviderCatalog,
  SUITE_SUNREY_ED25519_V1,
} from '@solstice/security';

import { civicRecordDigest } from '../codec/hash.ts';

export type ObserverCell = Readonly<{
  readonly cellId: string;
  readonly operatorId: string;
  readonly networkPath: string;
  readonly suiteId: string;
  readonly publicKeyHex: string;
}>;

export type ObserverRegistryEvent = Readonly<{
  readonly sequence: number;
  readonly op: 'ADD' | 'REMOVE';
  readonly cell: ObserverCell;
  readonly approvers: readonly string[];
  readonly eventDigest: string;
}>;

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function signatureProvider() {
  const suite = createDefaultCryptoSuiteRegistry().get(SUITE_SUNREY_ED25519_V1);
  if (!suite.ok || !suite.value.signatureAlgorithm) {
    throw new TypeError(`CryptoSuite ${SUITE_SUNREY_ED25519_V1} unavailable`);
  }
  const provider = createSecurityProviderCatalog().signature(suite.value.signatureAlgorithm);
  if (!provider.ok) {
    throw new TypeError(provider.error.message);
  }
  return { suiteId: suite.value.suiteId as string, provider: provider.value };
}

/** Governed, append-only registry of observer cells (two approvers per change). */
export class ObserverCellRegistry {
  private readonly log: ObserverRegistryEvent[] = [];
  private readonly active = new Map<string, ObserverCell>();

  apply(input: { readonly op: 'ADD' | 'REMOVE'; readonly cell: ObserverCell; readonly approvers: readonly string[] }): ObserverRegistryEvent {
    const approvers = [...new Set(input.approvers.filter((id) => id.length > 0))].sort(compareCodeUnits);
    if (approvers.length < 2) {
      throw new Error('observer registry changes need two distinct approvers');
    }
    if (input.op === 'ADD') {
      if (this.active.has(input.cell.cellId)) {
        throw new Error(`observer cell ${input.cell.cellId} already registered`);
      }
      if (input.cell.suiteId !== SUITE_SUNREY_ED25519_V1 || !/^[0-9a-f]{64}$/u.test(input.cell.publicKeyHex)) {
        throw new Error('observer cell needs a sunrey-ed25519-v1 public key');
      }
    } else if (!this.active.has(input.cell.cellId)) {
      throw new Error(`observer cell ${input.cell.cellId} is not registered`);
    }
    const sequence = this.log.length;
    const eventDigest = civicRecordDigest('sunrey/civic/observer_registry_event/v1', {
      sequence,
      op: input.op,
      cell: { ...input.cell },
      approvers,
      prev: sequence === 0 ? '0'.repeat(64) : this.log[sequence - 1]!.eventDigest,
    });
    const event = Object.freeze({
      sequence,
      op: input.op,
      cell: Object.freeze({ ...input.cell }),
      approvers: Object.freeze(approvers),
      eventDigest,
    });
    this.log.push(event);
    if (input.op === 'ADD') {
      this.active.set(input.cell.cellId, event.cell);
    } else {
      this.active.delete(input.cell.cellId);
    }
    return event;
  }

  get(cellId: string): ObserverCell | undefined {
    return this.active.get(cellId);
  }

  activeCells(): readonly ObserverCell[] {
    return Object.freeze([...this.active.values()].sort((a, b) => compareCodeUnits(a.cellId, b.cellId)));
  }

  events(): readonly ObserverRegistryEvent[] {
    return Object.freeze([...this.log]);
  }
}

export type ObservationKind = 'PRESENT' | 'ABSENT' | 'ALTERED' | 'UNAVAILABLE';

/** What one cell's independent fetch returned. */
export type ObserverFetchResult =
  | { readonly kind: 'HTTP'; readonly status: number; readonly bodyDigest?: string }
  | { readonly kind: 'REDIRECT'; readonly location: string; readonly relatedToSource: boolean }
  | { readonly kind: 'ERROR'; readonly code: 'TIMEOUT' | 'NETWORK' | 'TLS' };

/**
 * Only HTTP 404/410 or a redirect to an unrelated location is ABSENT.
 * A 2xx body is PRESENT when it matches the last anchored digest, else ALTERED.
 * Everything else (timeouts, 5xx, network errors, related redirects) is UNAVAILABLE.
 */
export function classifyObservation(
  fetch: ObserverFetchResult,
  anchoredDigest: string | null,
): { readonly kind: ObservationKind; readonly observedDigest: string | null } {
  if (fetch.kind === 'ERROR') {
    return { kind: 'UNAVAILABLE', observedDigest: null };
  }
  if (fetch.kind === 'REDIRECT') {
    return fetch.relatedToSource
      ? { kind: 'UNAVAILABLE', observedDigest: null }
      : { kind: 'ABSENT', observedDigest: null };
  }
  if (fetch.status === 404 || fetch.status === 410) {
    return { kind: 'ABSENT', observedDigest: null };
  }
  if (fetch.status >= 200 && fetch.status < 300 && fetch.bodyDigest) {
    const kind = anchoredDigest !== null && fetch.bodyDigest !== anchoredDigest ? 'ALTERED' : 'PRESENT';
    return { kind, observedDigest: fetch.bodyDigest };
  }
  return { kind: 'UNAVAILABLE', observedDigest: null };
}

export type ObserverAttestationBodyV1 = Readonly<{
  readonly schemaVersion: 'cip.observer_attestation.v1';
  readonly sourceId: string;
  readonly kind: ObservationKind;
  readonly observedDigest: string | null;
  readonly observedAt: string;
  readonly cellId: string;
}>;

export type ObserverAttestationV1 = ObserverAttestationBodyV1 &
  Readonly<{ readonly suiteId: string; readonly signatureHex: string; readonly attestationDigest: string }>;

function attestationMessage(body: ObserverAttestationBodyV1): Buffer {
  return Buffer.from(
    civicRecordDigest('sunrey/civic/observer_attestation/v1', {
      schemaVersion: body.schemaVersion,
      sourceId: body.sourceId,
      kind: body.kind,
      observedDigest: body.observedDigest,
      observedAt: body.observedAt,
      cellId: body.cellId,
    }),
    'hex',
  );
}

/** Public key for a 32-byte seed under the observer suite. */
export function observerPublicKeyFromSeed(seedHex: string, cellId: string): string {
  const { provider, suiteId } = signatureProvider();
  const derived = provider.fromSeed(seedHex, 'TRANSACTION_SIGNING', suiteId as never, cellId);
  if (!derived.ok) {
    throw new TypeError(derived.error.message);
  }
  return derived.value.publicKey.publicKeyHex;
}

export function signObserverAttestation(
  body: Omit<ObserverAttestationBodyV1, 'schemaVersion'>,
  cell: ObserverCell,
  seedHex: string,
): ObserverAttestationV1 {
  const { provider, suiteId } = signatureProvider();
  const full: ObserverAttestationBodyV1 = Object.freeze({ schemaVersion: 'cip.observer_attestation.v1', ...body });
  const message = attestationMessage(full);
  const signed = provider.signRaw(seedHex, cell.publicKeyHex, message);
  if (!signed.ok) {
    throw new TypeError(signed.error.message);
  }
  return Object.freeze({
    ...full,
    suiteId,
    signatureHex: signed.value.toString('hex'),
    attestationDigest: message.toString('hex'),
  });
}

export function verifyObserverAttestation(attestation: ObserverAttestationV1, registry: ObserverCellRegistry): boolean {
  const cell = registry.get(attestation.cellId);
  if (!cell || attestation.suiteId !== cell.suiteId) {
    return false;
  }
  const message = attestationMessage(attestation);
  if (message.toString('hex') !== attestation.attestationDigest) {
    return false;
  }
  const { provider } = signatureProvider();
  return provider.verifyRaw(cell.publicKeyHex, message, attestation.signatureHex).ok;
}

export type CorroborationPolicy = Readonly<{
  /** Minimum agreeing cells with distinct operators (default 2). */
  readonly minCells: number;
  /** Attestations must fall within this many milliseconds of the earliest one. */
  readonly windowMs: number;
}>;

export const DEFAULT_CORROBORATION_POLICY: CorroborationPolicy = Object.freeze({ minCells: 2, windowMs: 6 * 60 * 60 * 1000 });

export type CorroborationResult = Readonly<{
  readonly sourceId: string;
  readonly outcome: 'RECORDED' | 'DISPUTED' | 'INSUFFICIENT';
  readonly kind: 'ABSENT' | 'ALTERED' | null;
  readonly observedDigest: string | null;
  readonly agreeingCells: readonly string[];
  readonly contradictingCells: readonly string[];
  readonly attestations: readonly ObserverAttestationV1[];
  readonly rejectedAttestations: readonly ObserverAttestationV1[];
  readonly resultDigest: string;
}>;

/**
 * Decide whether independent signed observations corroborate an absence or
 * alteration. Invalid signatures, unregistered cells, duplicate cells and
 * out-of-window attestations are rejected; UNAVAILABLE never counts.
 */
export function corroborateObservations(input: {
  readonly sourceId: string;
  readonly attestations: readonly ObserverAttestationV1[];
  readonly registry: ObserverCellRegistry;
  readonly policy?: CorroborationPolicy;
}): CorroborationResult {
  const policy = input.policy ?? DEFAULT_CORROBORATION_POLICY;
  if (policy.minCells < 2) {
    throw new RangeError('minCells must be at least 2');
  }
  const accepted: ObserverAttestationV1[] = [];
  const rejected: ObserverAttestationV1[] = [];
  const seenCells = new Set<string>();
  const ordered = [...input.attestations].sort(
    (a, b) => compareCodeUnits(a.observedAt, b.observedAt) || compareCodeUnits(a.cellId, b.cellId),
  );
  const earliest = ordered.length > 0 ? Date.parse(ordered[0]!.observedAt) : 0;
  for (const attestation of ordered) {
    const inWindow = Date.parse(attestation.observedAt) - earliest <= policy.windowMs;
    if (
      attestation.sourceId !== input.sourceId ||
      seenCells.has(attestation.cellId) ||
      !inWindow ||
      !verifyObserverAttestation(attestation, input.registry)
    ) {
      rejected.push(attestation);
      continue;
    }
    seenCells.add(attestation.cellId);
    accepted.push(attestation);
  }
  const counted = accepted.filter((row) => row.kind !== 'UNAVAILABLE');
  const groups = new Map<string, ObserverAttestationV1[]>();
  for (const row of counted) {
    const key = `${row.kind}\u0000${row.observedDigest ?? ''}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const operatorsOf = (rows: readonly ObserverAttestationV1[]) =>
    new Set(rows.map((row) => input.registry.get(row.cellId)!.operatorId));

  let outcome: CorroborationResult['outcome'] = 'INSUFFICIENT';
  let kind: CorroborationResult['kind'] = null;
  let observedDigest: string | null = null;
  let agreeing: readonly ObserverAttestationV1[] = [];
  const changeGroups = [...groups.values()].filter((rows) => rows[0]!.kind !== 'PRESENT');
  if (groups.size > 1 && changeGroups.length > 0) {
    outcome = 'DISPUTED';
  } else if (changeGroups.length === 1) {
    const rows = changeGroups[0]!;
    if (operatorsOf(rows).size >= policy.minCells) {
      outcome = 'RECORDED';
      kind = rows[0]!.kind as 'ABSENT' | 'ALTERED';
      observedDigest = rows[0]!.observedDigest;
      agreeing = rows;
    }
  }
  const agreeingCells = agreeing.map((row) => row.cellId).sort(compareCodeUnits);
  // In a dispute, cells outside the strict majority group (by distinct operators) are contradicted.
  let contradictingCells: string[] = [];
  if (outcome === 'DISPUTED') {
    const ranked = [...groups.values()]
      .map((rows) => ({ rows, operators: operatorsOf(rows).size }))
      .sort((a, b) => b.operators - a.operators);
    const top = ranked[0];
    const strictMajority = top && (ranked.length === 1 || top.operators > ranked[1]!.operators);
    if (strictMajority) {
      const majorityCells = new Set(top.rows.map((row) => row.cellId));
      contradictingCells = counted
        .filter((row) => !majorityCells.has(row.cellId))
        .map((row) => row.cellId)
        .sort(compareCodeUnits);
    }
  }
  const resultDigest = civicRecordDigest('sunrey/civic/observer_corroboration/v1', {
    sourceId: input.sourceId,
    outcome,
    kind,
    observedDigest,
    minCells: policy.minCells,
    windowMs: policy.windowMs,
    agreeingCells,
    attestationDigests: accepted.map((row) => row.attestationDigest).sort(compareCodeUnits),
    rejectedDigests: rejected.map((row) => row.attestationDigest).sort(compareCodeUnits),
  });
  return Object.freeze({
    sourceId: input.sourceId,
    outcome,
    kind,
    observedDigest,
    agreeingCells: Object.freeze(agreeingCells),
    contradictingCells: Object.freeze(contradictingCells),
    attestations: Object.freeze(accepted),
    rejectedAttestations: Object.freeze(rejected),
    resultDigest,
  });
}

/** Flags cells that are repeatedly on the losing side of a corroboration. */
export class ObserverContradictionTracker {
  private readonly counts = new Map<string, number>();
  private readonly flagThreshold: number;

  constructor(flagThreshold = 3) {
    this.flagThreshold = flagThreshold;
  }

  record(result: CorroborationResult): void {
    for (const cellId of result.contradictingCells) {
      this.counts.set(cellId, (this.counts.get(cellId) ?? 0) + 1);
    }
  }

  flaggedForReview(): readonly string[] {
    return Object.freeze(
      [...this.counts.entries()]
        .filter(([, count]) => count >= this.flagThreshold)
        .map(([cellId]) => cellId)
        .sort(compareCodeUnits),
    );
  }
}
