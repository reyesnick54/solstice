import type { UtcInstant } from '@solstice/domain';

export type CivicCuratorRegistration = {
  readonly curatorId: string;
  readonly primaryReviewerId: string;
  readonly secondaryReviewerId: string;
  readonly registeredAt: UtcInstant;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
};

export type CivicCuratorStore = {
  readonly curators: ReadonlyMap<string, CivicCuratorRegistration>;
};

export function createCivicCuratorStore(
  registrations: readonly CivicCuratorRegistration[] = [],
): CivicCuratorStore {
  const map = new Map<string, CivicCuratorRegistration>();
  for (const entry of registrations) {
    map.set(entry.curatorId, entry);
  }
  return Object.freeze({ curators: map });
}

export type RegisterCuratorInput = Omit<CivicCuratorRegistration, 'legalReviewState'>;

export function registerCivicCurator(
  store: CivicCuratorStore,
  input: RegisterCuratorInput,
): { readonly store: CivicCuratorStore; readonly registration: CivicCuratorRegistration } {
  if (input.primaryReviewerId.length === 0 || input.secondaryReviewerId.length === 0) {
    throw new TypeError('curator registration requires two reviewer ids');
  }
  if (input.primaryReviewerId === input.secondaryReviewerId) {
    throw new TypeError('curator registration requires distinct primary and secondary reviewers');
  }
  if (store.curators.has(input.curatorId)) {
    throw new TypeError(`curator ${input.curatorId} is already registered`);
  }
  const registration = Object.freeze({
    ...input,
    legalReviewState: 'RESEARCH_REQUIRED' as const,
  });
  const next = new Map(store.curators);
  next.set(input.curatorId, registration);
  return { store: createCivicCuratorStore([...next.values()]), registration };
}

export function isRegisteredCurator(store: CivicCuratorStore, curatorId: string): boolean {
  return store.curators.has(curatorId);
}