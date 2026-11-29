export type CrossDomainEventSubscription = {
  readonly subscriptionId: string;
  readonly publisherOwner: string;
  readonly consumerOwner: string;
  readonly eventType: string;
  readonly mayMutateFinancialState: false;
  readonly requiresExecutionAuthority: boolean;
};

export const CANONICAL_CROSS_DOMAIN_EVENT_SUBSCRIPTIONS = Object.freeze([
  {
    subscriptionId: 'sub:nexus-status-to-consumer',
    publisherOwner: 'packages/sovereign-financial-fabric/src/nexus',
    consumerOwner: 'services/api',
    eventType: 'nexus.economic.status.changed',
    mayMutateFinancialState: false as const,
    requiresExecutionAuthority: false,
  },
  {
    subscriptionId: 'sub:prism-settlement-evidence-to-atlas',
    publisherOwner: 'packages/payments/src/prism',
    consumerOwner: 'packages/sunrey-chain/src/atlas',
    eventType: 'prism.settlement.evidence.sealed',
    mayMutateFinancialState: false as const,
    requiresExecutionAuthority: false,
  },
  {
    subscriptionId: 'sub:ledger-journal-to-evidence',
    publisherOwner: 'packages/ledger',
    consumerOwner: 'packages/evidence',
    eventType: 'ledger.journal.posted',
    mayMutateFinancialState: false as const,
    requiresExecutionAuthority: true,
  },
  {
    subscriptionId: 'sub:eaf-observation-to-nexus-correlation',
    publisherOwner: 'packages/sunrey-chain/src/oracle/production/economic-data-fabric',
    consumerOwner: 'packages/sovereign-financial-fabric/src/ecosystem-integration',
    eventType: 'eaf.economic.observation.recorded',
    mayMutateFinancialState: false as const,
    requiresExecutionAuthority: false,
  },
] satisfies readonly CrossDomainEventSubscription[]);

export function subscriptionsThatWouldMutateState(
  subs: readonly CrossDomainEventSubscription[],
): readonly CrossDomainEventSubscription[] {
  return Object.freeze(subs.filter((s) => s.mayMutateFinancialState));
}