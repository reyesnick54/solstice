import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import type { Finding } from './linter.ts';

const COMPETING_PATHS = [
  'packages/rey-beam',
  'packages/offline-beam',
  'packages/reybeam-ledger',
  'packages/reybeam-v2',
];

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    return out;
  }
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.git') {
      continue;
    }
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, out);
    } else if (entry.endsWith('.ts')) {
      out.push(full);
    }
  }
  return out;
}

export function lintReyBeamBoundary(root: string): Finding[] {
  const findings: Finding[] = [];
  for (const rel of COMPETING_PATHS) {
    if (existsSync(join(root, rel))) {
      findings.push({
        rule: 'duplicate-protected-system',
        file: rel,
        line: 1,
        message: 'competing ReyBeam path is forbidden; use packages/reybeam',
      });
    }
  }
  const base = join(root, 'packages/reybeam/src');
  if (!existsSync(base)) {
    return findings;
  }
  for (const file of walk(base)) {
    if (file.endsWith('.test.ts')) {
      continue;
    }
    const rel = file.replaceAll('\\', '/').replace(`${root.replaceAll('\\', '/')}/`, '');
    const source = readFileSync(file, 'utf8');
    if (/from ['"][^'"]*services\//.test(source) || /from ['"]@solstice\/[^'"]*-service/.test(source)) {
      findings.push({
        rule: 'illegal-package-dependency',
        file: rel,
        line: 1,
        message: 'ReyBeam must not import services',
      });
    }
    if (/AuthorityIssuer|execution-authority/.test(source)) {
      findings.push({
        rule: 'illegal-package-dependency',
        file: rel,
        line: 1,
        message: 'ReyBeam must not import Execution Authority issuers',
      });
    }
    if (/postJournal\s*\(|openAccount\s*\(/.test(source)) {
      findings.push({
        rule: 'unauthorized-mutator',
        file: rel,
        line: 1,
        message: 'ReyBeam must not post journals or open accounts in Wave 0 domain code',
      });
    }
    if (/node:net|node:fs|node:https|fetch\(/.test(source)) {
      findings.push({
        rule: 'illegal-package-dependency',
        file: rel,
        line: 1,
        message: 'ReyBeam must not perform disk or network I/O',
      });
    }
  }
  return findings;
}