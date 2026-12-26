import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { canonicalJson, sha256Hex } from '../../../evidence/src/vault.ts';

/** Repository root (monorepo). */
export function repoRootFrom(moduleUrl: string): string {
  return join(dirname(fileURLToPath(moduleUrl)), '../../../..');
}

export function digestCanonical(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

export function sha256FileHex(absPath: string): string {
  return createHash('sha256').update(readFileSync(absPath)).digest('hex');
}

export function relRepoPath(repoRoot: string, absPath: string): string {
  const normalized = absPath.replaceAll('\\', '/');
  const root = repoRoot.replaceAll('\\', '/').replace(/\/$/, '');
  if (normalized.startsWith(`${root}/`)) {
    return normalized.slice(root.length + 1);
  }
  return normalized;
}