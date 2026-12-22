/**
 * Synthetic observer cells for the Wave 4 fixture pipeline (simulation only).
 *
 * Four cells, four distinct operators, four network-path labels. Seeds are
 * derived from public labels (NOT_FOR_PRODUCTION), exactly like the
 * development validator keys. Each cell's fetch result is a per-cell fixture
 * behaviour, so tests can model a timeout or a disagreeing cell.
 */

import { createHash } from 'node:crypto';

import type { UtcInstant } from '@solstice/domain';
import { SUITE_SUNREY_ED25519_V1 } from '@solstice/security';

import {
  classifyObservation,
  corroborateObservations,
  ObserverCellRegistry,
  observerPublicKeyFromSeed,
  signObserverAttestation,
  type CorroborationPolicy,
  type CorroborationResult,
  type ObserverFetchResult,
} from './observers.ts';

export const FIXTURE_OBSERVER_CELL_IDS = Object.freeze(['cell.a', 'cell.b', 'cell.c', 'cell.d'] as const);
export const FIXTURE_OBSERVER_APPROVERS = Object.freeze(['gov.approver.alpha', 'gov.approver.beta'] as const);

export type FixtureCellBehaviour =
  | { readonly http: number; readonly bodyDigest?: string }
  | { readonly redirect: string; readonly related: boolean }
  | { readonly error: 'TIMEOUT' | 'NETWORK' | 'TLS' };

export type FixtureObservers = Readonly<{
  readonly registry: ObserverCellRegistry;
  readonly seedHexByCell: ReadonlyMap<string, string>;
}>;

export function fixtureObserverSeedHex(cellId: string): string {
  return createHash('sha256').update(`SUNREY_CIP_OBSERVER_FIXTURE_${cellId}_NOT_FOR_PRODUCTION`, 'utf8').digest('hex');
}

export function buildFixtureObserverCells(): FixtureObservers {
  const registry = new ObserverCellRegistry();
  const seedHexByCell = new Map<string, string>();
  for (const cellId of FIXTURE_OBSERVER_CELL_IDS) {
    const seedHex = fixtureObserverSeedHex(cellId);
    seedHexByCell.set(cellId, seedHex);
    const suffix = cellId.slice('cell.'.length);
    registry.apply({
      op: 'ADD',
      cell: {
        cellId,
        operatorId: `operator.${suffix}`,
        networkPath: `netpath.synthetic.${suffix}`,
        suiteId: SUITE_SUNREY_ED25519_V1,
        publicKeyHex: observerPublicKeyFromSeed(seedHex, cellId),
      },
      approvers: FIXTURE_OBSERVER_APPROVERS,
    });
  }
  return Object.freeze({ registry, seedHexByCell });
}

function toFetchResult(behaviour: FixtureCellBehaviour): ObserverFetchResult {
  if ('error' in behaviour) {
    return { kind: 'ERROR', code: behaviour.error };
  }
  if ('redirect' in behaviour) {
    return { kind: 'REDIRECT', location: behaviour.redirect, relatedToSource: behaviour.related };
  }
  return behaviour.bodyDigest === undefined
    ? { kind: 'HTTP', status: behaviour.http }
    : { kind: 'HTTP', status: behaviour.http, bodyDigest: behaviour.bodyDigest };
}

/** Each registered cell observes once with its own fixture behaviour and signs what it saw. */
export function observeSourceWithCells(input: {
  readonly observers: FixtureObservers;
  readonly sourceId: string;
  readonly behaviours: Readonly<Record<string, FixtureCellBehaviour>>;
  readonly anchoredDigest: string | null;
  readonly observedAt: UtcInstant;
  readonly policy?: CorroborationPolicy;
}): CorroborationResult {
  const attestations = [];
  for (const cell of input.observers.registry.activeCells()) {
    const behaviour = input.behaviours[cell.cellId];
    if (!behaviour) {
      continue;
    }
    const observed = classifyObservation(toFetchResult(behaviour), input.anchoredDigest);
    attestations.push(
      signObserverAttestation(
        {
          sourceId: input.sourceId,
          kind: observed.kind,
          observedDigest: observed.observedDigest,
          observedAt: input.observedAt as string,
          cellId: cell.cellId,
        },
        cell,
        input.observers.seedHexByCell.get(cell.cellId)!,
      ),
    );
  }
  return corroborateObservations({
    sourceId: input.sourceId,
    attestations,
    registry: input.observers.registry,
    ...(input.policy === undefined ? {} : { policy: input.policy }),
  });
}
