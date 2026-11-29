export type IntegrationAuditRow = {
  readonly subsystem: string;
  readonly component: string;
  readonly ownerPath: string;
  readonly integrationRole: string;
  readonly status: 'WIRED' | 'PORT_ONLY' | 'DOCUMENTED';
};

export function buildNexusPrismAtlasIntegrationAudit(): readonly IntegrationAuditRow[] {
  return Object.freeze([
    {
      subsystem: 'NEXUS',
      component: 'Economic Message Protocol',
      ownerPath: 'packages/sovereign-financial-fabric/src/nexus/economic-message-protocol',
      integrationRole: 'Schema validation and candidate ActionIntent translation',
      status: 'WIRED',
    },
    {
      subsystem: 'NEXUS',
      component: 'Proof of Economic Intent',
      ownerPath: 'packages/sovereign-financial-fabric/src/nexus/proof-of-economic-intent',
      integrationRole: 'Signed economic terms verification and ESC binding',
      status: 'WIRED',
    },
    {
      subsystem: 'NEXUS',
      component: 'Economic Communication Firewall',
      ownerPath: 'packages/sovereign-financial-fabric/src/nexus/economic-messaging-payment-integration/economic-communication-firewall.ts',
      integrationRole: 'Blocks ordinary text and injection from financial authority',
      status: 'WIRED',
    },
    {
      subsystem: 'PRISM',
      component: 'Economic Settlement Capsule',
      ownerPath: 'packages/payments/src/prism-economic-settlement-capsule',
      integrationRole: 'Reservation and simulated settlement execution',
      status: 'PORT_ONLY',
    },
    {
      subsystem: 'PRISM',
      component: 'Route optimizer / quotations',
      ownerPath: 'packages/platform/src/helios/prism-route-optimization',
      integrationRole: 'Eligible payment quotation into encrypted conversation',
      status: 'PORT_ONLY',
    },
    {
      subsystem: 'ATLAS',
      component: 'Settlement certificate',
      ownerPath: 'packages/sunrey-chain/src/atlas/settlement-certificate',
      integrationRole: 'Verified settlement certificate and reconciliation',
      status: 'PORT_ONLY',
    },
    {
      subsystem: 'ATLAS',
      component: 'Agent financial firewall',
      ownerPath: 'packages/sunrey-agent/src/institutional-firewall',
      integrationRole: 'Mandate-scoped agent commerce proposals',
      status: 'PORT_ONLY',
    },
    {
      subsystem: 'CANONICAL',
      component: 'Compliance Kernel',
      ownerPath: 'packages/kernel',
      integrationRole: 'Independent Execution Authority issuance',
      status: 'PORT_ONLY',
    },
    {
      subsystem: 'CANONICAL',
      component: 'Evidence Vault',
      ownerPath: 'packages/evidence',
      integrationRole: 'Hash-chained integration evidence',
      status: 'PORT_ONLY',
    },
    {
      subsystem: 'CANONICAL',
      component: 'Universal Ledger',
      ownerPath: 'packages/ledger',
      integrationRole: 'Authoritative balances via kernel-gated posting only',
      status: 'DOCUMENTED',
    },
  ]);
}