export type SandboxDeploymentManifest = {
  readonly schemaVersion: 'sff3-060-sandbox-deployment-v1';
  readonly environment: 'simulation';
  readonly reproducible: true;
  readonly remoteSandboxQualified: false;
  readonly remoteSandboxBlocker: string;
  readonly components: readonly {
    readonly id: string;
    readonly role: string;
    readonly artifact: string;
    readonly readinessProbe: string;
  }[];
  readonly database: {
    readonly engine: 'postgresql';
    readonly migrations: 'db/';
    readonly backupRequiredBeforeConsequentialMigration: true;
    readonly rollbackPreservesFinancialHistory: true;
  };
  readonly rollbackPlan: string;
};

export const SFF3_SANDBOX_DEPLOYMENT_MANIFEST: SandboxDeploymentManifest = Object.freeze({
  schemaVersion: 'sff3-060-sandbox-deployment-v1',
  environment: 'simulation',
  reproducible: true,
  remoteSandboxQualified: false,
  remoteSandboxBlocker:
    'No authorized sandbox deployment credentials in CI agent; local/container qualification only.',
  components: Object.freeze([
    {
      id: 'postgresql',
      role: 'operational persistence',
      artifact: 'db/migrations',
      readinessProbe: 'npm run db:migrate && npm run test:persistence',
    },
    {
      id: 'platform-api',
      role: 'Consumer BFF and /api/v1',
      artifact: 'services/api',
      readinessProbe: 'GET /health, GET /ready',
    },
    {
      id: 'sunrey-chain-sim',
      role: 'blockchain simulation node',
      artifact: 'packages/sunrey-chain',
      readinessProbe: 'test:blockchain',
    },
    {
      id: 'nexus-relay-sim',
      role: 'NEXUS relay fabric (simulation)',
      artifact: 'packages/sovereign-financial-fabric/src/nexus/relay-fabric',
      readinessProbe: 'tests/sff3-035-nexus-relay-fabric.test.ts',
    },
    {
      id: 'helios',
      role: 'institutional advisory (no autonomous execution)',
      artifact: 'packages/platform/src/helios',
      readinessProbe: 'helios engineering baseline qualify scripts',
    },
    {
      id: 'atlas-prism-rc',
      role: 'institutional integration qualification APIs',
      artifact: 'services/api atlas-prism + sff3-060 routes',
      readinessProbe: 'GET /api/v1/sff3/release-candidate/readiness',
    },
  ]),
  database: Object.freeze({
    engine: 'postgresql',
    migrations: 'db/',
    backupRequiredBeforeConsequentialMigration: true,
    rollbackPreservesFinancialHistory: true,
  }),
  rollbackPlan:
    'Roll back application images only; never reverse migrations that committed ledger journals. Use compensating entries for financial correction.',
});