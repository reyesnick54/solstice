import type { EcosystemIntegrationAuditRow } from './types.ts';

export function buildSovereignEcosystemIntegrationAudit(): readonly EcosystemIntegrationAuditRow[] {
  return Object.freeze([
    {
      subsystem: 'SUNREY_CHAIN',
      component: 'Native monetary state',
      canonicalOwner: 'packages/sunrey-chain',
      integrationRole: 'Authoritative SR/MR on-chain state',
      binding: 'DOCUMENTED',
      duplicateAuthority: false,
    },
    {
      subsystem: 'LEDGER',
      component: 'Universal Ledger',
      canonicalOwner: 'packages/ledger',
      integrationRole: 'Kernel-gated fiat accounting',
      binding: 'DOCUMENTED',
      duplicateAuthority: false,
    },
    {
      subsystem: 'EXCHANGE',
      component: 'Universal Exchange',
      canonicalOwner: 'packages/sunrey-exchange',
      integrationRole: 'Native market execution for SR/MR only',
      binding: 'PORT_ONLY',
      duplicateAuthority: false,
    },
    {
      subsystem: 'CUSTODY',
      component: 'Custody control plane',
      canonicalOwner: 'packages/custody',
      integrationRole: 'Custodial native asset management',
      binding: 'PORT_ONLY',
      duplicateAuthority: false,
    },
    {
      subsystem: 'HIN',
      component: 'Human Information Network',
      canonicalOwner: 'packages/information-market',
      integrationRole: 'Consent-bound information service requests',
      binding: 'PORT_ONLY',
      duplicateAuthority: false,
    },
    {
      subsystem: 'VAULT',
      component: 'Personal Data Vault',
      canonicalOwner: 'packages/personal-data-vault',
      integrationRole: 'Encrypted object references only on relay paths',
      binding: 'PORT_ONLY',
      duplicateAuthority: false,
    },
    {
      subsystem: 'PEG',
      component: 'Productive Economic Graph',
      canonicalOwner: 'packages/personal-economic-graph',
      integrationRole: 'Canonical productive economic relationships',
      binding: 'PORT_ONLY',
      duplicateAuthority: false,
    },
    {
      subsystem: 'EAF',
      component: 'Economic Awareness Fabric',
      canonicalOwner: 'packages/sunrey-chain/src/oracle/production/economic-data-fabric',
      integrationRole: 'Economic observation evaluation',
      binding: 'PORT_ONLY',
      duplicateAuthority: false,
    },
    {
      subsystem: 'ACCESS',
      component: 'SunRey Access V1',
      canonicalOwner: 'packages/sunrey-chain/src/access',
      integrationRole: 'Entitlement and funding model unchanged',
      binding: 'PORT_ONLY',
      duplicateAuthority: false,
    },
    {
      subsystem: 'HELIOS',
      component: 'Helios intelligence',
      canonicalOwner: 'packages/platform/src/helios',
      integrationRole: 'Recommendations and treasury objectives; no execution',
      binding: 'PORT_ONLY',
      duplicateAuthority: false,
    },
    {
      subsystem: 'ATLAS',
      component: 'Institutional gateway',
      canonicalOwner: 'packages/payments/src/atlas',
      integrationRole: 'Institutional state and settlement assurance',
      binding: 'WIRED',
      duplicateAuthority: false,
    },
    {
      subsystem: 'PRISM',
      component: 'Universal financial rail',
      canonicalOwner: 'packages/payments/src/prism',
      integrationRole: 'External settlement and SR/MR conversion orchestration',
      binding: 'WIRED',
      duplicateAuthority: false,
    },
    {
      subsystem: 'NEXUS',
      component: 'Economic messaging',
      canonicalOwner: 'packages/sovereign-financial-fabric/src/nexus',
      integrationRole: 'Authenticated economic intent transport',
      binding: 'WIRED',
      duplicateAuthority: false,
    },
    {
      subsystem: 'KERNEL',
      component: 'Compliance Kernel',
      canonicalOwner: 'packages/kernel',
      integrationRole: 'Consequential action eligibility',
      binding: 'PORT_ONLY',
      duplicateAuthority: false,
    },
    {
      subsystem: 'EVIDENCE',
      component: 'Evidence Vault',
      canonicalOwner: 'packages/evidence',
      integrationRole: 'Hash-chained integration timeline',
      binding: 'PORT_ONLY',
      duplicateAuthority: false,
    },
    {
      subsystem: 'INTEGRATION',
      component: 'SFF3 EconomicContext',
      canonicalOwner: 'packages/sovereign-financial-fabric/src/ecosystem-integration',
      integrationRole: 'Cross-system correlation and deduplication registry',
      binding: 'WIRED',
      duplicateAuthority: false,
    },
  ]);
}

export function auditRowsWithDuplicateAuthorities(
  rows: readonly EcosystemIntegrationAuditRow[],
): readonly EcosystemIntegrationAuditRow[] {
  return Object.freeze(rows.filter((row) => row.duplicateAuthority));
}

export function auditRowsWithGaps(rows: readonly EcosystemIntegrationAuditRow[]): readonly EcosystemIntegrationAuditRow[] {
  return Object.freeze(rows.filter((row) => row.binding === 'GAP'));
}