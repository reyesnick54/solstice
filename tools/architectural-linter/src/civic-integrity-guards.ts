import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import type { Finding } from './linter.ts';

const CIP_PKG = 'packages/civic-integrity';
const SKIP_DIR = new Set(['node_modules', '.git', 'dist', 'coverage']);

const COMPETING_CIP_PATHS = [
  'packages/civic-integrity-v2',
  'packages/civic-integrity-protocol',
  'packages/cip',
  'packages/cip-v2',
  'packages/skyrey-coin',
  'packages/skyrey-protocol',
  'packages/civic-score',
  'packages/civic-ranking',
  'packages/institutional-reputation',
] as const;

const FORBIDDEN_POLITICAL_FIELD_RE =
  /\b(politicalOpinion|political_opinion|partyAffiliation|party_affiliation|memberVote|member_vote|politicalBelief|political_belief)\s*[?!]?\s*:/;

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

function stripComments(line: string): string {
  return line.replace(/\/\/.*$/, '');
}

function finding(rule: string, file: string, line: number, message: string): Finding {
  return { rule, file, line, message };
}

function isImportLine(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith('import ') || /require\s*\(/.test(trimmed);
}

export function lintCivicIntegritySource(rel: string, source: string): Finding[] {
  const posix = rel.replaceAll('\\', '/');
  if (!posix.startsWith(`${CIP_PKG}/`)) {
    return [];
  }
  const isTest = /\.test\.ts$/.test(posix) || posix.includes('/__tests__/');
  if (isTest) {
    return [];
  }

  const findings: Finding[] = [];
  const lines = source.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const lineNo = i + 1;
    const raw = lines[i] ?? '';
    const trimmed = raw.trim();
    if (
      trimmed.startsWith('*') ||
      trimmed.startsWith('//') ||
      trimmed.startsWith('/*') ||
      trimmed.startsWith('*/')
    ) {
      continue;
    }
    const line = stripComments(raw);

    if (isImportLine(line)) {
      if (/\/services\//.test(line) || /from\s+['"][^'"]*services\//.test(line)) {
        findings.push(
          finding(
            'civic-integrity-imports-services',
            posix,
            lineNo,
            'packages/civic-integrity must not import services/*',
          ),
        );
      }
      if (/packages\/ledger\//.test(line) || /@solstice\/ledger/.test(line)) {
        findings.push(
          finding(
            'civic-integrity-imports-ledger',
            posix,
            lineNo,
            'packages/civic-integrity must not import the canonical ledger',
          ),
        );
      }
      if (/packages\/kernel\//.test(line) || /@solstice\/kernel/.test(line)) {
        findings.push(
          finding(
            'civic-integrity-imports-kernel',
            posix,
            lineNo,
            'packages/civic-integrity must not import the Compliance Kernel',
          ),
        );
      }
      if (
        /packages\/sunrey-exchange\//.test(line) ||
        /@solstice\/sunrey-exchange/.test(line)
      ) {
        findings.push(
          finding(
            'civic-integrity-imports-exchange',
            posix,
            lineNo,
            'packages/civic-integrity must not import the Exchange',
          ),
        );
      }
      if (/execution-authority/.test(line) || /AuthorityIssuer/.test(line) || /@solstice\/permissions/.test(line)) {
        findings.push(
          finding(
            'civic-integrity-imports-execution-authority',
            posix,
            lineNo,
            'packages/civic-integrity must not import Execution Authority issuance',
          ),
        );
      }
    }

    if (FORBIDDEN_POLITICAL_FIELD_RE.test(line)) {
      findings.push(
        finding(
          'civic-integrity-no-political-fields',
          posix,
          lineNo,
          'packages/civic-integrity must not declare political opinion, vote, party, affiliation, or belief fields',
        ),
      );
    }

    if (/\bMath\.random\s*\(/.test(line)) {
      findings.push(
        finding(
          'civic-integrity-no-math-random',
          posix,
          lineNo,
          'packages/civic-integrity must not use Math.random in domain logic',
        ),
      );
    }
  }

  return findings;
}

export function lintCivicIntegrityBoundary(root: string): Finding[] {
  const findings: Finding[] = [];

  for (const rel of COMPETING_CIP_PATHS) {
    if (existsSync(join(root, rel))) {
      findings.push(
        finding(
          'civic-integrity-competing-owner',
          rel,
          1,
          `competing CIP path '${rel}' is forbidden; extend packages/civic-integrity`,
        ),
      );
    }
  }

  const cipRoot = join(root, CIP_PKG, 'src');
  if (!existsSync(cipRoot)) {
    return findings;
  }

  for (const file of walk(cipRoot)) {
    const rel = relative(root, file).replaceAll('\\', '/');
    const source = readFileSync(file, 'utf8');
    findings.push(...lintCivicIntegritySource(rel, source));
  }

  const pkgJson = join(root, CIP_PKG, 'package.json');
  if (existsSync(pkgJson)) {
    const pkgSource = readFileSync(pkgJson, 'utf8');
    for (const blocked of [
      'services/',
      'packages/ledger',
      '@solstice/ledger',
      'packages/kernel',
      '@solstice/kernel',
      'packages/sunrey-exchange',
      '@solstice/sunrey-exchange',
      '@solstice/permissions',
    ]) {
      if (pkgSource.includes(blocked)) {
        findings.push(
          finding(
            'civic-integrity-forbidden-dependency',
            `${CIP_PKG}/package.json`,
            1,
            `packages/civic-integrity package.json must not depend on forbidden paths (${blocked})`,
          ),
        );
      }
    }
  }

  return findings;
}