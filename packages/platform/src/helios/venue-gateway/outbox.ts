import type { Clock } from '@solstice/config';
import type { UtcInstant } from '@solstice/domain';
import type {
  HeliosProviderOrderPort,
  ProviderCancelResult,
  ProviderQueryResult,
  ProviderSubmitRequest,
  ProviderSubmitResult,
  ProviderWebhookPayload,
  ProviderWebhookVerificationResult,
} from '../order-lifecycle/provider-port.ts';
import type { HeliosVenueOrderGateway, VenueOrderSnapshot } from './types.ts';

type FoundSnapshot = Extract<VenueOrderSnapshot, { kind: 'FOUND' }>;

const TERMINAL = new Set(['FILL', 'CANCELLED', 'REJECTED']);

/**
 * Synchronous HeliosProviderOrderPort backed by an outbox.
 *
 * The order lifecycle is synchronous; a real venue is not. `submit` and `cancel`
 * only queue work and answer PENDING. `query` answers from the latest venue
 * snapshot. VenueOrderPump does the actual venue I/O and the lifecycle then
 * reconciles from those snapshots. A submit is sent at most once per operation.
 */
export class OutboxHeliosProviderPort implements HeliosProviderOrderPort {
  readonly providerId: string;
  readonly environment: 'SIMULATION' | 'LIVE';
  readonly liveProviderConnected: boolean;

  private readonly queuedSubmits = new Map<string, ProviderSubmitRequest>();
  private readonly attempted = new Set<string>();
  private readonly queuedCancels = new Set<string>();
  private readonly snapshots = new Map<string, FoundSnapshot>();
  private readonly ambiguousSince = new Map<string, UtcInstant>();
  private readonly notes = new Map<string, string>();

  /** LIVE only when the gateway behind the pump uses a live transport. */
  constructor(providerId: string, environment: 'SIMULATION' | 'LIVE' = 'SIMULATION') {
    this.providerId = providerId;
    this.environment = environment;
    this.liveProviderConnected = environment === 'LIVE';
  }

  submit(request: ProviderSubmitRequest): ProviderSubmitResult {
    const ext = request.externalOperationId;
    const known = this.snapshots.get(ext);
    if (known) {
      return known.status === 'REJECTED'
        ? { outcome: 'REJECTED', providerOrderId: known.providerOrderId, evidenceRef: known.evidenceRef }
        : { outcome: 'ACKNOWLEDGED', providerOrderId: known.providerOrderId, evidenceRef: known.evidenceRef };
    }
    if (!this.attempted.has(ext) && !this.queuedSubmits.has(ext)) {
      this.queuedSubmits.set(ext, request);
    }
    return { outcome: 'PENDING', providerOrderId: `queued:${ext}`, evidenceRef: `outbox:submit:${ext}` };
  }

  query(externalOperationId: string): ProviderQueryResult {
    const snap = this.snapshots.get(externalOperationId);
    if (!snap) return { found: false, evidenceRef: null };
    return {
      found: true,
      providerOrderId: snap.providerOrderId,
      status: snap.status,
      fills: snap.fills,
      evidenceRef: snap.evidenceRef,
    };
  }

  cancel(_providerOrderId: string, externalOperationId: string): ProviderCancelResult {
    const snap = this.snapshots.get(externalOperationId);
    if (snap && TERMINAL.has(snap.status)) {
      return { outcome: 'CANCEL_REJECTED', evidenceRef: snap.evidenceRef };
    }
    if (this.queuedSubmits.has(externalOperationId) && !this.attempted.has(externalOperationId)) {
      // Never left SunRey: withdraw it from the outbox.
      this.queuedSubmits.delete(externalOperationId);
      this.snapshots.set(externalOperationId, {
        kind: 'FOUND',
        providerOrderId: `queued:${externalOperationId}`,
        status: 'CANCELLED',
        requestedQuantityUnits: '0',
        filledQuantityUnits: '0',
        fills: [],
        evidenceRef: `outbox:withdrawn:${externalOperationId}`,
      });
      return { outcome: 'CANCEL_ACKNOWLEDGED', evidenceRef: `outbox:withdrawn:${externalOperationId}` };
    }
    this.queuedCancels.add(externalOperationId);
    return { outcome: 'PENDING', evidenceRef: `outbox:cancel:${externalOperationId}` };
  }

  verifyWebhook(_payload: ProviderWebhookPayload): ProviderWebhookVerificationResult {
    // Venue state arrives only through authenticated queries, never webhooks.
    return { verified: false, reason: 'MALFORMED' };
  }

  // ---- used by VenueOrderPump ----

  takeSubmits(): ProviderSubmitRequest[] {
    const out = [...this.queuedSubmits.values()];
    this.queuedSubmits.clear();
    for (const request of out) this.attempted.add(request.externalOperationId);
    return out;
  }

  takeCancels(): string[] {
    const out = [...this.queuedCancels];
    this.queuedCancels.clear();
    return out;
  }

  requeueCancel(externalOperationId: string): void {
    this.queuedCancels.add(externalOperationId);
  }

  record(externalOperationId: string, snapshot: FoundSnapshot): void {
    this.snapshots.set(externalOperationId, snapshot);
    this.ambiguousSince.delete(externalOperationId);
  }

  recordRejected(externalOperationId: string, providerOrderId: string, evidenceRef: string, note: string): void {
    this.record(externalOperationId, {
      kind: 'FOUND',
      providerOrderId,
      status: 'REJECTED',
      requestedQuantityUnits: '0',
      filledQuantityUnits: '0',
      fills: [],
      evidenceRef,
    });
    this.notes.set(externalOperationId, note);
  }

  markAmbiguous(externalOperationId: string, at: UtcInstant): void {
    if (!this.ambiguousSince.has(externalOperationId)) this.ambiguousSince.set(externalOperationId, at);
  }

  ambiguous(): ReadonlyMap<string, UtcInstant> {
    return this.ambiguousSince;
  }

  /** Operations sent to the venue whose venue state is not yet final. */
  openOperations(): string[] {
    const out: string[] = [];
    for (const ext of this.attempted) {
      const snap = this.snapshots.get(ext);
      if (!snap || !TERMINAL.has(snap.status)) out.push(ext);
    }
    return out;
  }

  noteFor(externalOperationId: string): string | null {
    return this.notes.get(externalOperationId) ?? null;
  }
}

export type PumpReport = {
  readonly sent: readonly string[];
  readonly refreshed: readonly string[];
  readonly unresolved: readonly { readonly externalOperationId: string; readonly since: UtcInstant }[];
  readonly problems: readonly string[];
};

/**
 * Moves work between the outbox and the venue.
 * Ambiguous submits are never re-sent. They are looked up by their client order
 * id; only a venue answer of "no such order", repeated past a grace period,
 * resolves one as not placed.
 */
export class VenueOrderPump {
  private readonly port: OutboxHeliosProviderPort;
  private readonly gateway: HeliosVenueOrderGateway;
  private readonly clock: Clock;
  private readonly absentGraceMs: number;

  constructor(input: {
    readonly port: OutboxHeliosProviderPort;
    readonly gateway: HeliosVenueOrderGateway;
    readonly clock: Clock;
    readonly absentGraceMs?: number;
  }) {
    this.port = input.port;
    this.gateway = input.gateway;
    this.clock = input.clock;
    this.absentGraceMs = input.absentGraceMs ?? 120_000;
  }

  async drain(): Promise<PumpReport> {
    const sent: string[] = [];
    const refreshed: string[] = [];
    const problems: string[] = [];

    for (const request of this.port.takeSubmits()) {
      const ext = request.externalOperationId;
      sent.push(ext);
      const result = await this.gateway.submit(request);
      if (result.outcome === 'ACKNOWLEDGED' || result.outcome === 'PENDING') {
        this.port.record(ext, {
          kind: 'FOUND',
          providerOrderId: result.providerOrderId,
          status: result.outcome === 'ACKNOWLEDGED' ? 'ACKNOWLEDGED' : 'PENDING',
          requestedQuantityUnits: request.quantityUnits,
          filledQuantityUnits: '0',
          fills: [],
          evidenceRef: result.evidenceRef,
        });
      } else if (result.outcome === 'REJECTED') {
        this.port.recordRejected(ext, result.providerOrderId, result.evidenceRef, 'venue rejected the order');
      } else if (result.outcome === 'UNAVAILABLE') {
        this.port.recordRejected(ext, `not_placed:${ext}`, `outbox:not_placed:${ext}`, `not placed: ${result.message}`);
        problems.push(`${ext}: ${result.message}`);
      } else {
        this.port.markAmbiguous(ext, this.clock.now());
        problems.push(`${ext}: submit outcome unknown, reconciling by client order id`);
      }
    }

    for (const ext of this.port.takeCancels()) {
      const result = await this.gateway.cancel(ext);
      if (result.outcome === 'UNAVAILABLE') {
        this.port.requeueCancel(ext);
        problems.push(`${ext}: cancel not delivered (${result.message}), will retry`);
      }
    }

    for (const ext of this.port.openOperations()) {
      const snapshot = await this.gateway.queryByOperation(ext);
      if (snapshot.kind === 'FOUND') {
        this.port.record(ext, snapshot);
        refreshed.push(ext);
        continue;
      }
      if (snapshot.kind === 'UNREACHABLE') {
        problems.push(`${ext}: ${snapshot.message}`);
        continue;
      }
      const since = this.port.ambiguous().get(ext);
      if (!since) {
        problems.push(`${ext}: venue no longer lists an order it acknowledged; needs a person to check`);
        continue;
      }
      if (Date.parse(this.clock.now()) - Date.parse(since) >= this.absentGraceMs) {
        this.port.recordRejected(ext, `not_placed:${ext}`, snapshot.evidenceRef, 'venue confirmed no such order after grace period');
        refreshed.push(ext);
      }
    }

    const unresolved = [...this.port.ambiguous().entries()].map(([externalOperationId, since]) => ({ externalOperationId, since }));
    return { sent, refreshed, unresolved, problems };
  }
}
