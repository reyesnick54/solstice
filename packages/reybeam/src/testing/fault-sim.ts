import type { ReyBeamDurableCrashPhase, ReyBeamDurableMutation } from '../durable/types.ts';
import {
  ReyBeamDurableCrashError,
  ReyBeamDurableStore,
  type ReyBeamDurableResult,
} from '../durable/store.ts';
import { allReyBeamWave1InvariantsHeld, checkReyBeamWave1Invariants } from '../durable/invariants.ts';

/** Deterministic PRNG (mulberry32) for reproducible fault schedules in CI. */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
}

export type ReyBeamFaultKind = 'DROP' | 'DELAY' | 'DUPLICATE' | 'REORDER';

export type ReyBeamSimulatedMessage = Readonly<{
  readonly message_id: string;
  readonly mutation: ReyBeamDurableMutation;
  readonly at: string;
}>;

/** Probability scale for fault injection: 10_000 = certainty. */
export const REYBEAM_FAULT_PROBABILITY_SCALE = 10_000 as const;

export type ReyBeamFaultSimulatorConfig = Readonly<{
  readonly seed: number;
  /** Likelihood out of {@link REYBEAM_FAULT_PROBABILITY_SCALE}. */
  readonly dropProbability: number;
  readonly delayProbability: number;
  readonly duplicateProbability: number;
  readonly reorderWindow: number;
  readonly crashSchedule: readonly ReyBeamDurableCrashPhase[];
  readonly maxSteps: number;
}>;

export const DEFAULT_FAULT_SIM_CONFIG: ReyBeamFaultSimulatorConfig = Object.freeze({
  seed: 0x7e7_be41,
  dropProbability: 1_200,
  delayProbability: 1_000,
  duplicateProbability: 800,
  reorderWindow: 4,
  crashSchedule: Object.freeze(['NONE', 'NONE', 'BEFORE_COMMIT', 'NONE', 'AFTER_COMMIT', 'NONE'] as const),
  maxSteps: 256,
});

export type ReyBeamFaultSimulatorRun = Readonly<{
  readonly delivered: number;
  readonly dropped: number;
  readonly delayed: number;
  readonly duplicates: number;
  readonly crashes: number;
  readonly recoveries: number;
  readonly invariantsHeld: boolean;
}>;

type PendingMessage = ReyBeamSimulatedMessage & { readonly orderKey: number };

function rollFault(rng: () => number, probability: number): boolean {
  if (probability <= 0) {
    return false;
  }
  if (probability >= REYBEAM_FAULT_PROBABILITY_SCALE) {
    return true;
  }
  return rng() % REYBEAM_FAULT_PROBABILITY_SCALE < probability;
}

function pickCrashPhase(config: ReyBeamFaultSimulatorConfig, stepIndex: number): ReyBeamDurableCrashPhase {
  const schedule = config.crashSchedule;
  if (schedule.length === 0) {
    return 'NONE';
  }
  return schedule[stepIndex % schedule.length] ?? 'NONE';
}

/**
 * Seeded transport fault injector over the Wave 1 durable store.
 * Drops, delays, duplicates, and reorders deliveries; injects crashes between durable commits.
 */
export class ReyBeamFaultSimulator {
  readonly store: ReyBeamDurableStore;
  readonly config: ReyBeamFaultSimulatorConfig;
  private readonly rng: () => number;
  private pending: PendingMessage[] = [];
  private orderCounter = 0;
  private stepIndex = 0;

  constructor(config: Partial<ReyBeamFaultSimulatorConfig> = {}, store?: ReyBeamDurableStore) {
    this.config = Object.freeze({ ...DEFAULT_FAULT_SIM_CONFIG, ...config });
    this.rng = createSeededRng(this.config.seed);
    this.store = store ?? new ReyBeamDurableStore();
  }

  enqueue(message: ReyBeamSimulatedMessage): { readonly dropped: boolean; readonly duplicated: boolean } {
    if (rollFault(this.rng, this.config.dropProbability)) {
      return Object.freeze({ dropped: true, duplicated: false });
    }
    const primary: PendingMessage = {
      ...message,
      orderKey: this.orderCounter++,
    };
    const duplicated = rollFault(this.rng, this.config.duplicateProbability);
    if (duplicated) {
      this.pending.push({ ...primary, message_id: `${message.message_id}:dup` });
    }
    this.pending.push(primary);
    if (!rollFault(this.rng, this.config.delayProbability)) {
      this.flushReordered();
    }
    return Object.freeze({ dropped: false, duplicated });
  }

  private flushReordered(): void {
    if (this.pending.length === 0) {
      return;
    }
    const window = Math.min(this.config.reorderWindow, this.pending.length);
    const slice = this.pending.splice(0, window);
    slice.sort((a, b) => {
      if (a.orderKey === b.orderKey) {
        return 0;
      }
      return (this.rng() & 1) === 0 ? a.orderKey - b.orderKey : b.orderKey - a.orderKey;
    });
    this.pending.unshift(...slice);
  }

  deliverNext(): ReyBeamDurableResult<unknown> | 'QUEUE_EMPTY' | 'CRASHED' {
    this.flushReordered();
    if (this.pending.length === 0) {
      return 'QUEUE_EMPTY';
    }
    const next = this.pending.shift()!;
    const outcome = this.deliverMutation(next);
    if (outcome === 'CRASHED') {
      this.pending.unshift({ ...next, orderKey: this.orderCounter++ });
    }
    return outcome;
  }

  deliverMutation(message: ReyBeamSimulatedMessage): ReyBeamDurableResult<unknown> | 'CRASHED' {
    const crash = pickCrashPhase(this.config, this.stepIndex++);
    this.store.crashBeforeCommit = crash === 'NONE' ? 'NONE' : crash;
    try {
      return this.store.mutate(message.mutation, message.at);
    } catch (error) {
      if (error instanceof ReyBeamDurableCrashError) {
        this.store.recoverFromCrash();
        return 'CRASHED';
      }
      throw error;
    } finally {
      this.store.crashBeforeCommit = 'NONE';
    }
  }

  runUntilIdle(messages?: readonly ReyBeamSimulatedMessage[]): ReyBeamFaultSimulatorRun {
    let delivered = 0;
    let dropped = 0;
    let delayed = 0;
    let duplicates = 0;
    let crashes = 0;
    let recoveries = 0;

    if (messages) {
      for (const message of messages) {
        const enq = this.enqueue(message);
        if (enq.dropped) {
          dropped += 1;
        }
        if (enq.duplicated) {
          duplicates += 1;
        } else {
          delayed += 0;
        }
      }
    }
    this.flushReordered();

    for (let i = 0; i < this.config.maxSteps; i += 1) {
      const outcome = this.deliverNext();
      if (outcome === 'QUEUE_EMPTY') {
        break;
      }
      if (outcome === 'CRASHED') {
        crashes += 1;
        recoveries += 1;
        continue;
      }
      delivered += 1;
    }

    const invariants = checkReyBeamWave1Invariants(this.store.exportSnapshot());
    return Object.freeze({
      delivered,
      dropped,
      delayed,
      duplicates,
      crashes,
      recoveries,
      invariantsHeld: allReyBeamWave1InvariantsHeld(invariants),
    });
  }
}

export function simulateMessageBatch(
  messages: readonly ReyBeamSimulatedMessage[],
  config: Partial<ReyBeamFaultSimulatorConfig> = {},
): ReyBeamFaultSimulatorRun {
  const sim = new ReyBeamFaultSimulator(config);
  return sim.runUntilIdle(messages);
}