import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { buildProductCapabilityManifest } from './manifest.ts';
import { SFF3_054_REFERENCE } from './posture.ts';

export type ProductizationReadinessRow = {
  readonly capabilityId: string;
  readonly backendReady: boolean;
  readonly apiReady: boolean;
  readonly frontendIntegrated: boolean;
  readonly sandboxQualified: boolean;
  readonly blocked: boolean;
  readonly notes: string;
};

export type Sff3ProductApiReadinessReport = {
  readonly schema: 'sunrey.sff3.product-api-readiness.v1';
  readonly reference: typeof SFF3_054_REFERENCE;
  readonly generatedAt: string;
  readonly readyForProduction: false;
  readonly rows: readonly ProductizationReadinessRow[];
  readonly frontendWorkRemaining: readonly string[];
  readonly unresolvedBlockers: readonly string[];
};

const FRONTEND_REPOS_CHECKED = Object.freeze([
  'Mobile and institutional frontends are out of repository scope for this chunk.',
  'Consumer BFF contracts in services/api and api/*.openapi.yaml are the integration source of truth.',
]);

export function resolveRepositoryReleaseSha(repoRoot: string): string {
  try {
    return execSync('git rev-parse --short HEAD', { cwd: repoRoot, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

export function buildSff3ProductApiReadinessReport(repoRoot: string, nowUtc: string): Sff3ProductApiReadinessReport {
  const manifest = buildProductCapabilityManifest(nowUtc);
  const rows: ProductizationReadinessRow[] = manifest.capabilities.map((cap) => {
    const backendReady = cap.implementationStatus === 'IMPLEMENTED';
    const apiReady = Boolean(cap.consumerBffPath || cap.platformApiPath);
    const sandboxQualified = cap.sandboxStatus === 'SANDBOX_DEMO' || cap.sandboxStatus === 'SIMULATION';
    const blocked =
      cap.implementationStatus === 'BLOCKED' ||
      cap.runtimeAvailability === 'DISABLED' ||
      cap.runtimeAvailability === 'NOT_AVAILABLE';
    return Object.freeze({
      capabilityId: cap.capabilityId,
      backendReady,
      apiReady,
      frontendIntegrated: Boolean(cap.consumerBffPath),
      sandboxQualified,
      blocked,
      notes: cap.disabledReason ?? (cap.limitations.join('; ') || 'simulation path available'),
    });
  });

  const requiredPaths = [
    'packages/sovereign-financial-fabric/src/product-apis/index.ts',
    'services/api/src/sff3-product-routes.ts',
    'services/api/src/consumer/sff3-product-dispatch.ts',
    'api/sff3-product-v1.openapi.yaml',
    'docs/architecture/sff-3.0/SFF3-054_PRODUCT_API_READINESS_REPORT.md',
    'tests/sff3-054-product-apis.test.ts',
  ];

  const missing = requiredPaths.filter((rel) => !existsSync(join(repoRoot, rel)));

  return Object.freeze({
    schema: 'sunrey.sff3.product-api-readiness.v1',
    reference: SFF3_054_REFERENCE,
    generatedAt: nowUtc,
    readyForProduction: false,
    rows: Object.freeze(rows),
    frontendWorkRemaining: FRONTEND_REPOS_CHECKED,
    unresolvedBlockers: Object.freeze([
      'ENVIRONMENT remains simulation; LIVE_* flags are false.',
      'Production activation cannot be enabled through administrative APIs.',
      ...missing.map((path) => `Missing artifact: ${path}`),
    ]),
  });
}