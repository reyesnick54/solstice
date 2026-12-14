import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import type { Finding } from './linter.ts';

const REYBEAM_PKG = 'packages/reybeam';
const SKIP_DIR = new Set(['node_modules', '.git', 'dist', 'coverage']);

const COMPETING_LEDGER_OR_MINT_PATHS = [
  'packages/reybeam-ledger',
  'packages/reybeam-mint',
  'packages/offline-beam-ledger',
  'packages/offline-transfer-ledger',
  'packages/beam-ledger',
  'packages/beam-mint',
] as const;

const COMPETING_PRODUCT_PATHS = [
  'packages/rey-beam',
  'packages/reybeam-v2',
  'packages/offline-messaging',
  'packages/offline-money-transfer',
  'packages/reybeam-messaging',
] as const;

const PERCENTAGE_RETURN_FIELD_RE =
  /\b(percentageReturn|returnPercentage|percentReturn|percent_return|returnPercentage|blendedReturn|blended_return)\s*[?!]?\s*:/;

const YIELD_FIELD_RE =
  /\b(yield|yieldPct|yieldRate|yield_rate|annualYield|growthRate|apy|apr)\s*[?!]?\s*:/i;

const YIELD_IDENTIFIER_RE =
  /\b(percentageReturn|returnPercentage|yieldPct|annualYield|growthRate|apy|APR)\b/i;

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

export function lintReyBeamSource(rel: string, source: string): Finding[] {
  const posix = rel.replaceAll('\\', '/');
  if (!posix.startsWith(`${REYBEAM_PKG}/`)) {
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
            'reybeam-imports-services',
            posix,
            lineNo,
            'packages/reybeam must not import services/*',
          ),
        );
      }
      if (
        /packages\/ledger\//.test(line) ||
        /@solstice\/ledger/.test(line) ||
        /\/ledger\/src\//.test(line)
      ) {
        findings.push(
          finding(
            'reybeam-imports-ledger',
            posix,
            lineNo,
            'packages/reybeam must not import the canonical ledger',
          ),
        );
      }
      if (
        /packages\/kernel\//.test(line) ||
        /@solstice\/kernel/.test(line) ||
        /compliance-kernel/.test(line) ||
        /\/kernel\/src\//.test(line)
      ) {
        findings.push(
          finding(
            'reybeam-imports-kernel',
            posix,
            lineNo,
            'packages/reybeam must not import the Compliance Kernel',
          ),
        );
      }
      if (/execution-authority/.test(line) || /AuthorityIssuer/.test(line)) {
        findings.push(
          finding(
            'reybeam-imports-execution-authority-issuer',
            posix,
            lineNo,
            'packages/reybeam must not import Execution Authority issuance',
          ),
        );
      }
    }

    if (PERCENTAGE_RETURN_FIELD_RE.test(line)) {
      findings.push(
        finding(
          'reybeam-no-percentage-return-field',
          posix,
          lineNo,
          'packages/reybeam must not declare a percentage-return field',
        ),
      );
    }

    if (YIELD_FIELD_RE.test(line)) {
      findings.push(
        finding(
          'reybeam-no-yield-field',
          posix,
          lineNo,
          'packages/reybeam must not declare a yield or growth-rate field',
        ),
      );
    }

    if (YIELD_IDENTIFIER_RE.test(line) && !PERCENTAGE_RETURN_FIELD_RE.test(line) && !YIELD_FIELD_RE.test(line)) {
      findings.push(
        finding(
          'reybeam-no-yield-field',
          posix,
          lineNo,
          'yield or percentage-return identifier is forbidden in packages/reybeam',
        ),
      );
    }

    if (/\bparseFloat\s*\(/.test(line) || /\bNumber\s*\(/.test(line)) {
      findings.push(
        finding(
          'reybeam-integer-minor-units',
          posix,
          lineNo,
          'packages/reybeam must use integer minor units; floating-point coercion is forbidden',
        ),
      );
    }
    if (/(?<![.\w])\d+\.\d+(?![.\w])/.test(line) && !/schemaVersion/.test(line)) {
      findings.push(
        finding(
          'reybeam-integer-minor-units',
          posix,
          lineNo,
          'packages/reybeam must use integer minor units; floating-point literals are forbidden',
        ),
      );
    }
    if (/\bMath\.(round|floor|ceil|pow)\s*\(/.test(line)) {
      findings.push(
        finding(
          'reybeam-integer-minor-units',
          posix,
          lineNo,
          'packages/reybeam must use integer minor units; use bigint rounding instead of Math.*',
        ),
      );
    }
    if (
      /(?<![A-Za-z0-9_])(?:amount|balance|money|cents|debit|credit|principal|minorUnits|minor_units)\s*\??\s*:\s*number\b/.test(
        line,
      )
    ) {
      findings.push(
        finding(
          'reybeam-integer-minor-units',
          posix,
          lineNo,
          'money amounts in packages/reybeam must not be typed as number',
        ),
      );
    }

    if (/\bpostJournal\s*\(/.test(line) || /\.journals\.push\s*\(/.test(line)) {
      findings.push(
        finding(
          'reybeam-imports-ledger',
          posix,
          lineNo,
          'packages/reybeam must not write ledger journals',
        ),
      );
    }
    if (/new\s+AuthorityIssuer|AuthorityIssuer\.issue|issuer\.issue\s*\(/.test(line)) {
      findings.push(
        finding(
          'reybeam-imports-execution-authority-issuer',
          posix,
          lineNo,
          'packages/reybeam must not issue Execution Authority',
        ),
      );
    }
    if (/kernel\.submit\s*\(/.test(line)) {
      findings.push(
        finding(
          'reybeam-imports-kernel',
          posix,
          lineNo,
          'packages/reybeam must not submit to the Compliance Kernel',
        ),
      );
    }
  }

  return findings;
}

export function lintReyBeamBoundary(root: string): Finding[] {
  const findings: Finding[] = [];

  for (const rel of COMPETING_LEDGER_OR_MINT_PATHS) {
    if (existsSync(join(root, rel))) {
      findings.push(
        finding(
          'reybeam-competing-ledger-or-mint',
          rel,
          1,
          `competing ReyBeam ledger or mint path '${rel}' is forbidden; extend canonical ledger and monetary constitution owners`,
        ),
      );
    }
  }

  for (const rel of COMPETING_PRODUCT_PATHS) {
    if (existsSync(join(root, rel))) {
      findings.push(
        finding(
          'duplicate-protected-system',
          rel,
          1,
          'competing ReyBeam path is forbidden; use packages/reybeam',
        ),
      );
    }
  }

  const reybeamRoot = join(root, REYBEAM_PKG, 'src');
  if (!existsSync(reybeamRoot)) {
    return findings;
  }

  for (const file of walk(reybeamRoot)) {
    const rel = relative(root, file).replaceAll('\\', '/');
    const source = readFileSync(file, 'utf8');
    findings.push(...lintReyBeamSource(rel, source));
  }

  const pkgJson = join(root, REYBEAM_PKG, 'package.json');
  if (existsSync(pkgJson)) {
    const pkgSource = readFileSync(pkgJson, 'utf8');
    for (const blocked of ['services/', 'packages/ledger', '@solstice/ledger', 'packages/kernel', '@solstice/kernel']) {
      if (pkgSource.includes(blocked)) {
        findings.push(
          finding(
            'reybeam-imports-services',
            `${REYBEAM_PKG}/package.json`,
            1,
            `packages/reybeam package.json must not depend on forbidden paths (${blocked})`,
          ),
        );
      }
    }
  }

  return findings;
}