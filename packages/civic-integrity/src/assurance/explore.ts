/**
 * Explicit-state exploration (TLC algorithm twin) for bounded CIP state machines.
 */

import type { FormalModelBounds, ModelCheckResult, PropertyCheckResult } from './types.ts';

export type Transition<S> = {
  readonly name: string;
  readonly next: S | null;
};

export type FormalModel<S> = {
  readonly modelId: string;
  readonly modelVersion: string;
  readonly bounds: FormalModelBounds;
  readonly init: () => S;
  readonly next: (state: S) => readonly Transition<S>[];
  readonly key: (state: S) => string;
  readonly invariants: Readonly<Record<string, (state: S) => boolean>>;
  readonly actionProperties?: Readonly<Record<string, (before: S, action: string, after: S) => boolean>>;
};

export function exploreModel<S>(model: FormalModel<S>): ModelCheckResult {
  const propertyNames = [
    ...Object.keys(model.invariants),
    ...Object.keys(model.actionProperties ?? {}),
  ];
  const propertyFails = new Map<string, string[]>();
  const visited = new Set<string>();
  const queue: S[] = [model.init()];
  visited.add(model.key(queue[0]!));
  let statesExplored = 0;

  while (queue.length > 0) {
    const state = queue.shift()!;
    statesExplored += 1;
    if (statesExplored > model.bounds.maxStates) {
      throw new Error(`${model.modelId} exceeded maxStates bound ${model.bounds.maxStates}`);
    }
    for (const [property, check] of Object.entries(model.invariants)) {
      if (!check(state)) {
        const trace = propertyFails.get(property) ?? [];
        if (trace.length === 0) {
          propertyFails.set(property, [model.key(state)]);
        }
      }
    }
    for (const step of model.next(state)) {
      if (step.next === null) {
        continue;
      }
      for (const [property, check] of Object.entries(model.actionProperties ?? {})) {
        if (!check(state, step.name, step.next)) {
          const trace = propertyFails.get(property) ?? [];
          if (trace.length === 0) {
            propertyFails.set(property, [model.key(state), step.name, model.key(step.next)]);
          }
        }
      }
      const key = model.key(step.next);
      if (!visited.has(key)) {
        visited.add(key);
        queue.push(step.next);
      }
    }
  }

  const properties: PropertyCheckResult[] = propertyNames.map((property) => {
    const trace = propertyFails.get(property);
    if (!trace) {
      return {
        property,
        result: 'VERIFIED_WITHIN_MODEL_BOUNDS',
        counterexampleRef: null,
      };
    }
    return {
      property,
      result: 'COUNTEREXAMPLE_FOUND',
      counterexampleRef: trace.join(' -> '),
    };
  });
  const failed = properties.find((row) => row.result !== 'VERIFIED_WITHIN_MODEL_BOUNDS');
  const result = failed ? 'COUNTEREXAMPLE_FOUND' : 'VERIFIED_WITHIN_MODEL_BOUNDS';
  return {
    modelId: model.modelId,
    modelVersion: model.modelVersion,
    tool: 'TLA+/TLC executable twin',
    bounds: model.bounds,
    properties,
    statesExplored,
    result,
    counterexampleRef: failed?.counterexampleRef ?? null,
  };
}

export function requireVerified(result: ModelCheckResult): void {
  if (result.result !== 'VERIFIED_WITHIN_MODEL_BOUNDS') {
    const failed = result.properties.filter((row) => row.result !== 'VERIFIED_WITHIN_MODEL_BOUNDS');
    throw new Error(
      `${result.modelId} was not model-checked within bounds: ${failed.map((row) => row.property).join(', ')}`,
    );
  }
}