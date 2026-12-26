import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { digestCanonical } from './canonical.ts';

export const CRYPTO_INVENTORY_SCHEMA = 'sunrey.skyrey.crypto_inventory.v1' as const;

export type SkyreyCryptoInventoryEntry = {
  readonly id: string;
  readonly purpose: string;
  readonly algorithm: string;
  readonly owner: string;
  readonly versionSource: 'npm-lockfile' | 'cargo-lock' | 'node-builtin' | 'in-repo';
  readonly version: string;
  readonly location: string;
};

export type SkyreyCryptoInventory = {
  readonly schema: typeof CRYPTO_INVENTORY_SCHEMA;
  readonly packId: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
  readonly entries: readonly SkyreyCryptoInventoryEntry[];
  readonly inventoryDigest: string;
};

function readNpmLockVersion(repoRoot: string, packageName: string): string | null {
  const lockPath = join(repoRoot, 'package-lock.json');
  if (!existsSync(lockPath)) return null;
  const lock = JSON.parse(readFileSync(lockPath, 'utf8')) as { packages?: Record<string, { version?: string }> };
  const direct = lock.packages?.[`node_modules/${packageName}`]?.version;
  if (direct) return direct;
  const nested = Object.entries(lock.packages ?? {}).find(([key]) => key.endsWith(`/node_modules/${packageName}`));
  return nested?.[1]?.version ?? null;
}

function readCargoLockVersion(repoRoot: string, crateName: string): string | null {
  const lockPath = join(repoRoot, 'packages/sunrey-chain/rust/Cargo.lock');
  if (!existsSync(lockPath)) return null;
  const body = readFileSync(lockPath, 'utf8');
  const match = body.match(new RegExp(`^name = "${crateName}"\\nversion = "([^"]+)"`, 'm'));
  return match?.[1] ?? null;
}

const CURATED_ENTRIES: readonly Omit<SkyreyCryptoInventoryEntry, 'version'>[] = Object.freeze([
  {
    id: 'civic-envelope-hash',
    purpose: 'CIP API envelope digests and assurance manifests',
    algorithm: 'SHA-256',
    owner: 'packages/evidence',
    versionSource: 'node-builtin',
    location: 'node:crypto createHash',
  },
  {
    id: 'subject-representative-ed25519',
    purpose: 'Right-of-reply and subject representative signatures',
    algorithm: 'Ed25519',
    owner: 'packages/civic-integrity',
    versionSource: 'node-builtin',
    location: 'node:crypto generateKeyPairSync(ed25519)',
  },
  {
    id: 'noble-post-quantum-hybrid',
    purpose: 'Wave 7 hybrid PQ rehearsal (simulation only)',
    algorithm: 'ML-DSA / hybrid via @noble/post-quantum',
    owner: 'packages/civic-integrity/tests',
    versionSource: 'npm-lockfile',
    location: 'node_modules/@noble/post-quantum',
  },
  {
    id: 'noble-curves-ed25519',
    purpose: 'Noble curves dependency for civic PQ fixtures',
    algorithm: 'Ed25519 (library)',
    owner: 'packages/civic-integrity',
    versionSource: 'npm-lockfile',
    location: 'node_modules/@noble/curves',
  },
  {
    id: 'openapi-yaml',
    purpose: 'OpenAPI / AsyncAPI contract parsing in CI',
    algorithm: 'YAML parse only (no cryptography)',
    owner: 'scripts/check-yaml-integrity.mjs',
    versionSource: 'npm-lockfile',
    location: 'node_modules/yaml',
  },
  {
    id: 'testimony-shamir-gf256',
    purpose: 'Threshold testimony vault Shamir shares (simulation)',
    algorithm: 'Shamir GF(256) + AEAD-HMAC',
    owner: 'packages/security',
    versionSource: 'in-repo',
    location: 'packages/security/src/shamir',
  },
  {
    id: 'chain-consensus-ed25519',
    purpose: 'SkyRey chain consensus signing (Rust testnet)',
    algorithm: 'Ed25519-dalek',
    owner: 'packages/sunrey-chain/rust',
    versionSource: 'cargo-lock',
    location: 'packages/sunrey-chain/rust/Cargo.lock#ed25519-dalek',
  },
]);

function resolveVersion(repoRoot: string, entry: Omit<SkyreyCryptoInventoryEntry, 'version'>): string {
  switch (entry.versionSource) {
    case 'node-builtin':
      return 'node-22';
    case 'in-repo':
      return '0.1.0';
    case 'npm-lockfile': {
      const pkg =
        entry.location === 'node_modules/@noble/post-quantum'
          ? '@noble/post-quantum'
          : entry.location === 'node_modules/@noble/curves'
            ? '@noble/curves'
            : entry.location === 'node_modules/yaml'
              ? 'yaml'
              : null;
      return pkg ? readNpmLockVersion(repoRoot, pkg) ?? 'unknown' : 'unknown';
    }
    case 'cargo-lock':
      return readCargoLockVersion(repoRoot, 'ed25519-dalek') ?? 'unknown';
    default:
      return 'unknown';
  }
}

export function buildSkyreyCryptoInventory(input: {
  readonly repoRoot: string;
  readonly packId?: string;
}): SkyreyCryptoInventory {
  const packId = input.packId ?? 'skyrey-crypto-inventory-v1';
  const entries = Object.freeze(
    CURATED_ENTRIES.map((row) =>
      Object.freeze({
        ...row,
        version: resolveVersion(input.repoRoot, row),
      }),
    ).sort((a, b) => a.id.localeCompare(b.id, 'en')),
  );
  const body = {
    schema: CRYPTO_INVENTORY_SCHEMA,
    packId,
    legalReviewState: 'RESEARCH_REQUIRED' as const,
    entries,
  };
  return Object.freeze({ ...body, inventoryDigest: digestCanonical(body) });
}
