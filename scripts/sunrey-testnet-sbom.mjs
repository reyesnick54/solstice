#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.cwd();
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

function sha256File(rel) {
  const path = join(root, rel);
  if (!existsSync(path)) {
    return null;
  }
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function noblePostQuantumComponent() {
  const lockPath = join(root, 'package-lock.json');
  if (!existsSync(lockPath)) {
    return [];
  }
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  const packageKey = Object.keys(lock.packages ?? {}).find(
    (key) => key === 'node_modules/@noble/post-quantum' || key.endsWith('/node_modules/@noble/post-quantum'),
  );
  const entry = packageKey ? lock.packages[packageKey] : undefined;
  if (!entry?.version) {
    return [];
  }
  return [
    {
      type: 'library',
      name: '@noble/post-quantum',
      version: entry.version,
      licenses: [{ license: { id: 'MIT' } }],
      hashes: sha256File('package-lock.json')
        ? [{ alg: 'SHA-256', content: sha256File('package-lock.json') }]
        : [],
      properties: [
        { name: 'purpose', value: 'standardized-pqc-testnet' },
        { name: 'mainnetActivation', value: 'false' },
      ],
    },
  ];
}

const components = [
  { name: 'package-lock.json', path: 'package-lock.json', version: '0.1.0' },
  { name: 'sunrey-chain-rust-lock', path: 'packages/sunrey-chain/rust/Cargo.lock', version: '0.1.0' },
  { name: 'sunrey-chain-node-lock', path: 'packages/sunrey-chain/node/Cargo.lock', version: '0.1.0' },
  { name: 'srcb-v1', path: 'packages/sunrey-chain/schemas/srcb-v1.json', version: '1' },
].flatMap((row) => {
  const hash = sha256File(row.path);
  return hash
    ? [{ type: 'file', name: row.name, version: row.version, hashes: [{ alg: 'SHA-256', content: hash }] }]
    : [];
}).concat(noblePostQuantumComponent());

const sbom = {
  bomFormat: 'CycloneDX',
  specVersion: '1.5',
  version: 1,
  metadata: {
    timestamp: '1970-01-01T00:00:00Z',
    component: { type: 'application', name: 'sunrey-testnet', version: '0.1.0' },
  },
  components,
};

const manifest = {
  sourceCommit: process.env.GITHUB_SHA ?? 'local',
  rustToolchain: '1.83.0',
  nodeToolchain: '22',
  dependencyLockHashes: {
    packageLock: sha256File('package-lock.json'),
    cargoLock: sha256File('packages/sunrey-chain/rust/Cargo.lock'),
  },
  imageDigest: 'sha256:local-unsigned',
  binaryHashes: {},
  protocolSchemaHash: sha256File('packages/sunrey-chain/schemas/srcb-v1.json'),
  genesisToolVersion: 'sunrey-genesis/1',
  environment: 'simulation',
};

if (isMain && !process.argv.includes('--civic')) {
  const outDir = join(root, 'dist', 'testnet-release');
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'sbom.cdx.json'), `${JSON.stringify(sbom, null, 2)}\n`);
  writeFileSync(join(outDir, 'release-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  process.stdout.write(`${join(outDir, 'sbom.cdx.json')}\n`);
}

// ── Wave 11 / P11.9: CycloneDX SBOM for the civic packages and their dependency closure ──────────

/** Workspace packages whose dependency closure the SkyRey audit package covers. */
export const CIVIC_SBOM_ROOTS = Object.freeze([
  'packages/civic-integrity',
  'packages/sunrey-sdk',
  'packages/sunrey-explorer',
  'packages/security',
]);

/** Rust crates whose dependency closure the SkyRey audit package covers. */
export const CIVIC_SBOM_CRATES = Object.freeze(['sunrey-sdk', 'sunrey-native-assets', 'sunrey-protocol', 'sunrey-assurance']);

function npmClosure(repoRoot) {
  const lock = JSON.parse(readFileSync(join(repoRoot, 'package-lock.json'), 'utf8'));
  const packages = lock.packages ?? {};
  const byName = new Map();
  for (const [key, entry] of Object.entries(packages)) {
    if (key.startsWith('node_modules/') && !key.slice('node_modules/'.length).includes('/node_modules/')) {
      byName.set(key.slice('node_modules/'.length), { key, entry });
    }
  }
  const seen = new Map();
  const queue = [...CIVIC_SBOM_ROOTS];
  const visitedWorkspaces = new Set();
  while (queue.length > 0) {
    const ref = queue.shift();
    const entry = packages[ref];
    if (!entry) continue;
    const deps = { ...(entry.dependencies ?? {}), ...(entry.peerDependencies ?? {}) };
    for (const name of Object.keys(deps)) {
      const hit = byName.get(name);
      if (!hit) continue;
      if (hit.entry.link && hit.entry.resolved) {
        if (!visitedWorkspaces.has(hit.entry.resolved)) {
          visitedWorkspaces.add(hit.entry.resolved);
          queue.push(hit.entry.resolved);
        }
        continue;
      }
      if (seen.has(name)) continue;
      seen.set(name, hit.entry);
      queue.push(hit.key);
    }
  }
  return [...seen.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function cargoClosure(repoRoot) {
  const text = readFileSync(join(repoRoot, 'packages/sunrey-chain/rust/Cargo.lock'), 'utf8');
  const blocks = text.split('[[package]]').slice(1).map((block) => {
    const name = /\nname = "([^"]+)"/.exec(block)?.[1];
    const version = /\nversion = "([^"]+)"/.exec(block)?.[1];
    const checksum = /\nchecksum = "([^"]+)"/.exec(block)?.[1] ?? null;
    const depsBlock = /\ndependencies = \[([\s\S]*?)\]/.exec(block)?.[1] ?? '';
    const deps = [...depsBlock.matchAll(/"([^" ]+)(?: [^"]*)?"/g)].map((m) => m[1]);
    return { name, version, checksum, deps };
  });
  const byName = new Map(blocks.map((b) => [b.name, b]));
  const seen = new Map();
  const queue = [...CIVIC_SBOM_CRATES];
  while (queue.length > 0) {
    const name = queue.shift();
    if (seen.has(name)) continue;
    const block = byName.get(name);
    if (!block) continue;
    seen.set(name, block);
    queue.push(...block.deps);
  }
  return [...seen.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** Deterministic CycloneDX 1.5 SBOM for the civic packages (npm and Cargo closures). */
export function buildCivicCycloneDxSbom(repoRoot = root) {
  const npm = npmClosure(repoRoot).map(([name, entry]) => ({
    type: 'library',
    'bom-ref': `pkg:npm/${name}@${entry.version}`,
    name,
    version: entry.version,
    purl: `pkg:npm/${name}@${entry.version}`,
    ...(entry.license ? { licenses: [{ license: { id: entry.license } }] } : {}),
    ...(entry.integrity ? { hashes: [{ alg: entry.integrity.startsWith('sha512-') ? 'SHA-512' : 'SHA-256', content: Buffer.from(entry.integrity.split('-')[1], 'base64').toString('hex') }] } : {}),
  }));
  const cargo = cargoClosure(repoRoot).map((crate) => ({
    type: 'library',
    'bom-ref': `pkg:cargo/${crate.name}@${crate.version}`,
    name: crate.name,
    version: crate.version,
    purl: `pkg:cargo/${crate.name}@${crate.version}`,
    ...(crate.checksum ? { hashes: [{ alg: 'SHA-256', content: crate.checksum }] } : {}),
  }));
  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    version: 1,
    metadata: {
      timestamp: '1970-01-01T00:00:00Z',
      component: { type: 'application', name: 'sunrey-skyrey-civic', version: '0.1.0' },
      properties: [{ name: 'roots', value: [...CIVIC_SBOM_ROOTS, ...CIVIC_SBOM_CRATES].join(',') }],
    },
    components: [...npm, ...cargo],
  };
}

if (isMain && process.argv.includes('--civic')) {
  process.stdout.write(`${JSON.stringify(buildCivicCycloneDxSbom(), null, 2)}\n`);
}
