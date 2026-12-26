#!/usr/bin/env node
/**
 * Wave 11 (P11.7 review): the capability activation test hooks must never be reachable from
 * production code. `runWithLiveCapabilityResolutionOptions`, `capabilityActivationStoreWithActive`,
 * `createActivationStoreWithActiveCapabilities`, `createCapabilityActivationStore` and the
 * `activationStore` resolution option build or inject a non-production activation store; only test
 * files may use them. Adapters may pass a caller's `liveGate` through, but no production code may
 * construct one, so in production the gate is always the production store. Writing to `productionCapabilityActivationStore` is allowed only inside packages/config.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCAN_DIRS = ['packages', 'services', 'apps', 'scripts', 'tools'];
const DEFINERS = new Set([
  'packages/config/src/live-capabilities.ts',
  'packages/config/src/live-capability-resolution-context.ts',
  'packages/config/src/capability-activation-state-machine.ts',
  'packages/config/src/index.ts',
  'scripts/check-capability-activation-test-hooks.mjs',
]);
const HOOK =
  /\b(runWithLiveCapabilityResolutionOptions|capabilityActivationStoreWithActive|createActivationStoreWithActiveCapabilities|createCapabilityActivationStore|liveGateFor)\b|\bactivationStore\s*:/;
const PROD_STORE_WRITE = /\bproductionCapabilityActivationStore\s*\.\s*set\s*\(/;

export function isTestFile(rel) {
  return /\.test\.(ts|mts|mjs|js)$/.test(rel) || rel.includes('/tests/') || rel.startsWith('tests/') || rel.includes('/test-support/');
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name === 'target' || name.startsWith('.')) continue;
    const abs = join(dir, name);
    const st = statSync(abs);
    if (st.isDirectory()) yield* walk(abs);
    else if (/\.(ts|mts|mjs|js|tsx)$/.test(name)) yield abs;
  }
}

export function findCapabilityActivationHookViolations(root = ROOT) {
  const findings = [];
  for (const top of SCAN_DIRS) {
    let base;
    try {
      base = join(root, top);
      statSync(base);
    } catch {
      continue;
    }
    for (const abs of walk(base)) {
      const rel = relative(root, abs).replaceAll('\\', '/');
      if (DEFINERS.has(rel) || isTestFile(rel)) continue;
      const text = readFileSync(abs, 'utf8');
      const lines = text.split('\n');
      lines.forEach((line, index) => {
        if (HOOK.test(line)) findings.push(`${rel}:${index + 1}: capability activation test hook used outside a test file`);
        if (PROD_STORE_WRITE.test(line) && !rel.startsWith('packages/config/')) {
          findings.push(`${rel}:${index + 1}: writes the production capability activation store`);
        }
      });
    }
  }
  return findings;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const findings = findCapabilityActivationHookViolations();
  if (findings.length > 0) {
    for (const f of findings) console.error(f);
    console.error(`[check:activation-test-hooks] ${findings.length} violation(s)`);
    process.exit(1);
  }
  console.log('[check:activation-test-hooks] test hooks are used only by tests');
}
