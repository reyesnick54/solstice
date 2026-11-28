/**
 * ATLAS Release Candidate qualification report (truthful, simulation-only).
 */

import {
  ATLAS_LIVE_CONNECTIVITY_ENABLED,
  ATLAS_PRODUCTION_ACTIVE,
  ATLAS_PRODUCTION_AUTHORIZED,
} from '../types.ts';
import { ATLAS_RC_CAPABILITY_ID, ATLAS_RC_SCHEMA_VERSION } from './constants.ts';
import type { AtlasOperationalMetrics } from './metrics.ts';

export type AtlasReadinessCategory =
  | 'IMPLEMENTED_CODE'
  | 'INTEGRATED_FUNCTIONALITY'
  | 'RUNTIME_VERIFIED'
  | 'SIMULATION_ONLY'
  | 'EXTERNAL_PARTNER_DEPENDENCY'
  | 'SECURITY_AUDIT_REQUIRED'
  | 'REGULATORY_APPROVAL_REQUIRED'
  | 'ENGINEERING_GAP';

export type AtlasReadinessEntry = {
  readonly item: string;
  readonly category: AtlasReadinessCategory;
  readonly notes: string;
};

export type AtlasReleaseCandidateReadinessReport = {
  readonly schemaVersion: typeof ATLAS_RC_SCHEMA_VERSION;
  readonly capabilityId: typeof ATLAS_RC_CAPABILITY_ID;
  readonly generatedAt: string;
  readonly productionActive: false;
  readonly liveConnectivityEnabled: false;
  readonly productionAuthorized: false;
  readonly readyForLiveRegulatedBanking: false;
  readonly metrics: AtlasOperationalMetrics;
  readonly entries: readonly AtlasReadinessEntry[];
  readonly unresolvedDependencies: readonly string[];
};

export function buildAtlasReleaseCandidateReadinessReport(metrics: AtlasOperationalMetrics): AtlasReleaseCandidateReadinessReport {
  const entries: AtlasReadinessEntry[] = [
    {
      item: 'Institutional Integration Gateway',
      category: 'RUNTIME_VERIFIED',
      notes: 'packages/sunrey-chain/src/atlas — three-institution harness verified in simulation.',
    },
    {
      item: 'ISO 20022 messaging',
      category: 'INTEGRATED_FUNCTIONALITY',
      notes: 'packages/payments/src/atlas — simulation adapters wired through orchestrator ports.',
    },
    {
      item: 'Cryptographic Ledger Twin + institutional state',
      category: 'INTEGRATED_FUNCTIONALITY',
      notes: 'packages/treasury and packages/sunrey-chain institutional-state — EGSE uses twin seals.',
    },
    {
      item: 'Settlement Certificate Protocol',
      category: 'RUNTIME_VERIFIED',
      notes: 'SFF shared foundation digest + local verification in release-candidate module.',
    },
    {
      item: 'Live bank connectivity',
      category: 'EXTERNAL_PARTNER_DEPENDENCY',
      notes: 'No live institutional endpoints; ATLAS_LIVE_CONNECTIVITY_ENABLED remains false.',
    },
    {
      item: 'Production regulatory approval',
      category: 'REGULATORY_APPROVAL_REQUIRED',
      notes: 'Not claimed by this release candidate.',
    },
    {
      item: 'External security audit',
      category: 'SECURITY_AUDIT_REQUIRED',
      notes: 'Engineering qualification only; independent audit not performed in-repo.',
    },
    {
      item: 'Holds PostgreSQL durability',
      category: 'ENGINEERING_GAP',
      notes: 'Documented in ATLAS gap analysis; not resolved in SFF3-018.',
    },
  ];

  return Object.freeze({
    schemaVersion: ATLAS_RC_SCHEMA_VERSION,
    capabilityId: ATLAS_RC_CAPABILITY_ID,
    generatedAt: new Date().toISOString(),
    productionActive: ATLAS_PRODUCTION_ACTIVE,
    liveConnectivityEnabled: ATLAS_LIVE_CONNECTIVITY_ENABLED,
    productionAuthorized: ATLAS_PRODUCTION_AUTHORIZED,
    readyForLiveRegulatedBanking: false,
    metrics,
    entries: Object.freeze(entries),
    unresolvedDependencies: Object.freeze([
      'Live institutional partner onboarding',
      'Qualified security audit and penetration test',
      'Counsel-confirmed corridor activation',
      'Production holds and ledger-twin PostgreSQL durability',
    ]),
  });
}