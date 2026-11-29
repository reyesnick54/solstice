import { existsSync } from 'node:fs';
import { join } from 'node:path';

export type HeliosAtlasIntegrationAuditRow = {
  readonly component: string;
  readonly ownerPath: string;
  readonly integrated: boolean;
  readonly intelligenceOnly: boolean;
  readonly duplicateAuthorityRisk: boolean;
};

const COMPONENT_MAP: readonly {
  readonly component: string;
  readonly ownerPath: string;
  readonly intelligenceOnly: boolean;
}[] = Object.freeze([
  Object.freeze({ component: 'Helios Engine', ownerPath: 'packages/platform/src/helios', intelligenceOnly: true }),
  Object.freeze({ component: 'Growth Orchestrator', ownerPath: 'packages/platform/src/helios', intelligenceOnly: true }),
  Object.freeze({ component: 'Agentic Capital Mesh', ownerPath: 'packages/platform/src/helios', intelligenceOnly: true }),
  Object.freeze({ component: 'Strategy Lab', ownerPath: 'packages/platform/src/helios/institutional-treasury/strategy-lab-bridge.ts', intelligenceOnly: true }),
  Object.freeze({ component: 'Model orchestration', ownerPath: 'packages/platform/src/helios', intelligenceOnly: true }),
  Object.freeze({ component: 'Economic Awareness Fabric', ownerPath: 'packages/personal-economic-graph', intelligenceOnly: true }),
  Object.freeze({ component: 'ATLAS Institutional Integration Gateway', ownerPath: 'packages/treasury/src/atlas', intelligenceOnly: false }),
  Object.freeze({ component: 'Cryptographic Ledger Twin', ownerPath: 'db/customer/migrations/V073__atlas_cryptographic_ledger_twin.sql', intelligenceOnly: false }),
  Object.freeze({ component: 'Evidence Verification Engine', ownerPath: 'packages/evidence', intelligenceOnly: false }),
  Object.freeze({ component: 'Evidence-Gated Spendability', ownerPath: 'packages/treasury/src/atlas', intelligenceOnly: false }),
  Object.freeze({ component: 'Institutional Monetary Policy Compiler', ownerPath: 'packages/kernel/src/policy/institutional-impc', intelligenceOnly: false }),
  Object.freeze({ component: 'ATLAS treasury intelligence', ownerPath: 'packages/platform/src/helios/institutional-treasury', intelligenceOnly: true }),
  Object.freeze({ component: 'ATLAS Agent Financial Firewall', ownerPath: 'packages/sunrey-agent/src/institutional-firewall', intelligenceOnly: false }),
  Object.freeze({ component: 'PRISM payment routing', ownerPath: 'packages/payments/src/prism-route-optimizer', intelligenceOnly: false }),
  Object.freeze({ component: 'PRISM liquidity infrastructure', ownerPath: 'packages/payments/src/prism', intelligenceOnly: false }),
  Object.freeze({ component: 'Treasury Exposure Controls', ownerPath: 'packages/payments/src/prism/treasury-exposure', intelligenceOnly: false }),
  Object.freeze({ component: 'Compliance Kernel', ownerPath: 'packages/kernel', intelligenceOnly: false }),
  Object.freeze({ component: 'Execution Authority', ownerPath: 'packages/permissions', intelligenceOnly: false }),
]);

export function buildHeliosAtlasIntegrationAudit(repoRoot: string): readonly HeliosAtlasIntegrationAuditRow[] {
  return Object.freeze(
    COMPONENT_MAP.map((row) => {
      const integrated = existsSync(join(repoRoot, row.ownerPath));
      return Object.freeze({
        component: row.component,
        ownerPath: row.ownerPath,
        integrated,
        intelligenceOnly: row.intelligenceOnly,
        duplicateAuthorityRisk: false,
      });
    }),
  );
}

export function materialIntegrationCount(rows: readonly HeliosAtlasIntegrationAuditRow[]): number {
  return rows.filter((r) => r.integrated).length;
}