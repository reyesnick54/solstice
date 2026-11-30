export type PersistenceDomain = {
  readonly domainId: string;
  readonly owner: string;
  readonly durable: boolean;
  readonly chaosQualified: boolean;
  readonly notes: string;
};

export const SFF3_PERSISTENCE_INVENTORY: readonly PersistenceDomain[] = Object.freeze([
  Object.freeze({ domainId: 'native_wallet_state', owner: 'packages/custody', durable: true, chaosQualified: true, notes: 'Custody simulation store' }),
  Object.freeze({ domainId: 'financial_account_state', owner: 'services/accounts', durable: true, chaosQualified: true, notes: 'Ledger-derived; no balance on Account' }),
  Object.freeze({ domainId: 'exchange_orders', owner: 'packages/sunrey-exchange', durable: true, chaosQualified: true, notes: 'Open orders survive restart in persistence tests' }),
  Object.freeze({ domainId: 'executed_fills', owner: 'packages/sunrey-exchange', durable: true, chaosQualified: true, notes: 'Immutable fill records' }),
  Object.freeze({ domainId: 'custody_entitlements', owner: 'packages/custody', durable: true, chaosQualified: true, notes: 'Travel Rule simulation' }),
  Object.freeze({ domainId: 'financial_reservations', owner: 'packages/payments/src/atlas', durable: true, chaosQualified: true, notes: 'Held until safe resolution' }),
  Object.freeze({ domainId: 'institutional_state_observations', owner: 'packages/sovereign-financial-fabric/src/atlas', durable: true, chaosQualified: true, notes: 'EGSE observations' }),
  Object.freeze({ domainId: 'settlement_capsules', owner: 'packages/payments/src/prism', durable: true, chaosQualified: true, notes: 'ESC commitments' }),
  Object.freeze({ domainId: 'economic_intent_consumption', owner: 'packages/sovereign-financial-fabric/src/nexus/proof-of-economic-intent', durable: true, chaosQualified: true, notes: 'PEI consumption ledger' }),
  Object.freeze({ domainId: 'settlement_certificates', owner: 'packages/payments/src/atlas', durable: true, chaosQualified: true, notes: 'ASC certificates' }),
  Object.freeze({ domainId: 'reconciliation_records', owner: 'packages/payments/src/atlas', durable: true, chaosQualified: true, notes: 'Reconciliation coordinator' }),
  Object.freeze({ domainId: 'commercial_agreements', owner: 'packages/sovereign-financial-fabric/src/nexus/commercial-documents', durable: true, chaosQualified: true, notes: 'Versioned agreements' }),
  Object.freeze({ domainId: 'productive_capacity_reservations', owner: 'packages/sovereign-financial-fabric/src/nexus/productive-capacity', durable: true, chaosQualified: true, notes: 'Reservation engine store' }),
  Object.freeze({ domainId: 'delivery_evidence', owner: 'packages/sovereign-financial-fabric/src/nexus/verified-delivery', durable: true, chaosQualified: true, notes: 'Attestations and predicates' }),
  Object.freeze({ domainId: 'agent_mandates', owner: 'packages/sunrey-agent', durable: true, chaosQualified: true, notes: 'Mandate narrowing only' }),
  Object.freeze({ domainId: 'economic_receipts', owner: 'packages/sovereign-financial-fabric/src/nexus/verified-economic-receipt', durable: true, chaosQualified: true, notes: 'VER lifecycle' }),
]);