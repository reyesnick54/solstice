import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import type { Finding } from './linter.ts';

const SKIP_DIR = new Set(['node_modules', '.git', 'dist', 'coverage']);

const COMPETING_SFF3_PACKAGES = [
  'packages/atlas',
  'packages/agent-firewall',
  'packages/atlas-agent',
  'packages/institutional-agent-authority',
  'packages/prism',
  'packages/nexus',
  'packages/sff3-ledger',
  'packages/sovereign-ledger',
  'packages/financial-fabric-v2',
  'packages/universal-ledger-v2',
  'packages/settlement-engine-v2',
  'packages/atlas-prism',
  'packages/atlas-prism-integration',
  'packages/institutional-settlement-engine',
  'packages/sovereign-ecosystem',
  'packages/ecosystem-integration',
  'packages/universal-ecosystem',
] as const;

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    return out;
  }
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIR.has(entry)) {
      continue;
    }
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      walk(full, out);
    } else if (entry.endsWith('.ts') && !entry.endsWith('.d.ts')) {
      out.push(full);
    }
  }
  return out;
}

function finding(rule: string, file: string, line: number, message: string): Finding {
  return { rule, file, line, message };
}

export function lintSff3Boundary(root: string): Finding[] {
  const findings: Finding[] = [];
  for (const alias of COMPETING_SFF3_PACKAGES) {
    if (existsSync(join(root, alias))) {
      findings.push(
        finding(
          'competing-sff3-family',
          alias,
          1,
          `competing SFF3 package '${alias}' exists; extend packages/sovereign-financial-fabric`,
        ),
      );
    }
  }

  const files = walk(root);
  for (const file of files) {
    const rel = relative(root, file).replaceAll('\\', '/');
    if (!rel.startsWith('packages/sovereign-financial-fabric/')) {
      continue;
    }
    if (rel.endsWith('.test.ts')) {
      continue;
    }
    const source = readFileSync(file, 'utf8');
    const lines = source.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? '';
      const lineNo = i + 1;
      if (/postJournal\s*\(|openAccount\s*\(|issueExecutionAuthority/.test(line)) {
        findings.push(
          finding(
            'sff3-bypasses-canonical-authority',
            rel,
            lineNo,
            'SFF3 integration foundations must not post journals, open accounts, or issue Execution Authority',
          ),
        );
      }
      if (/LIVE_[A-Z_]+\s*=\s*true|ENVIRONMENT\s*=\s*['"]production['"]/.test(line)) {
        findings.push(
          finding(
            'sff3-production-activation',
            rel,
            lineNo,
            'SFF3 foundations must not activate production or flip LIVE_* flags',
          ),
        );
      }
    }
  }

  return findings;
}