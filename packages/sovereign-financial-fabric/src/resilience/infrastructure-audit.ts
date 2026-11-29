import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type InfrastructureAuditRow = {
  readonly domain: string;
  readonly artifact: string;
  readonly present: boolean;
  readonly notes: string;
};

const AUDIT_TARGETS: readonly { readonly domain: string; readonly artifact: string; readonly notes: string }[] =
  Object.freeze([
    { domain: 'hetzner_deployment', artifact: 'deploy/sunrey-sandbox-hetzner/docker-compose.yml', notes: 'Simulation sandbox stack' },
    { domain: 'containers', artifact: 'infra/sandbox/docker-compose.yml', notes: 'Local sandbox compose' },
    { domain: 'postgresql', artifact: 'infra/postgres/docker-compose.yml', notes: 'PostgreSQL 16 persistence' },
    { domain: 'migrations', artifact: 'db/customer', notes: 'Versioned customer DB migrations' },
    { domain: 'blockchain_node', artifact: 'packages/sunrey-chain/node', notes: 'Validator/node sources' },
    { domain: 'exchange_workers', artifact: 'packages/sunrey-exchange', notes: 'Canonical exchange' },
    { domain: 'custody', artifact: 'packages/custody', notes: 'Simulation custody plane' },
    { domain: 'ledger', artifact: 'packages/ledger', notes: 'Append-only journals' },
    { domain: 'provider_runtime', artifact: 'packages/sunrey-chain/src/providers/production-binding', notes: 'Provider binding (inactive)' },
    { domain: 'helios', artifact: 'packages/platform/src/helios', notes: 'Helios platform slice' },
    { domain: 'atlas', artifact: 'packages/payments/src/atlas', notes: 'ATLAS institutional payments' },
    { domain: 'prism', artifact: 'packages/payments/src/prism', notes: 'PRISM rails' },
    { domain: 'nexus_relay', artifact: 'packages/sovereign-financial-fabric/src/nexus/relay-fabric', notes: 'NEXUS relay fabric' },
    { domain: 'evidence', artifact: 'packages/evidence', notes: 'Hash-chained Evidence Vault' },
    { domain: 'background_jobs', artifact: 'packages/events', notes: 'Durable events/outbox' },
    { domain: 'observability', artifact: 'packages/sunrey-chain/src/ops', notes: 'Ops, backup, chaos' },
    { domain: 'disaster_recovery', artifact: 'packages/persistence/src/production/recovery', notes: 'Persistence recovery gates' },
    { domain: 'chaos_scripts', artifact: 'scripts/chaos', notes: 'Sandbox chaos automation' },
    { domain: 'terraform', artifact: 'infra/sunrey-production', notes: 'Preproduction topology modules' },
  ]);

export type InfrastructureAuditReport = {
  readonly rows: readonly InfrastructureAuditRow[];
  readonly presentCount: number;
  readonly requiredPresent: boolean;
  readonly hetznerSimulationOnly: boolean | null;
};

function hetznerPosture(repoRoot: string): boolean | null {
  const path = join(repoRoot, 'deploy/sunrey-sandbox-hetzner/docker-compose.yml');
  if (!existsSync(path)) {
    return null;
  }
  const source = readFileSync(path, 'utf8');
  return (
    source.includes('ENVIRONMENT: simulation') &&
    source.includes('LIVE_CONNECTIVITY_ENABLED: "false"') &&
    !source.includes('LIVE_CONNECTIVITY_ENABLED: "true"')
  );
}

export function buildInfrastructureAudit(repoRoot: string): InfrastructureAuditReport {
  const rows: InfrastructureAuditRow[] = AUDIT_TARGETS.map((target) => {
    const present = existsSync(join(repoRoot, target.artifact));
    return Object.freeze({ domain: target.domain, artifact: target.artifact, present, notes: target.notes });
  });
  const presentCount = rows.filter((r) => r.present).length;
  return Object.freeze({
    rows: Object.freeze(rows),
    presentCount,
    requiredPresent: presentCount >= AUDIT_TARGETS.length - 1,
    hetznerSimulationOnly: hetznerPosture(repoRoot),
  });
}