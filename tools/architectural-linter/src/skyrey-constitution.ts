import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

import type { Finding } from './linter.ts';

const SKIP_DIR = new Set(['node_modules', '.git', 'dist', 'coverage', 'vendor']);
const CIVIC_PKG = 'packages/civic-integrity';
const DENYLIST_REL = `${CIVIC_PKG}/src/graph/denylist.ts`;
const ADR_0053_REL = 'docs/architecture/ADR-0053-skyrey-civic-integrity-protocol.md';

const RESERVED_WORKSPACE_ROOTS = [
  'packages/skyrey-coin',
  'packages/skyrey-mint',
  'packages/skyrey-ledger',
  'packages/civic-integrity-v2',
  'packages/civic-score',
  'packages/civic-ranking',
  'packages/civic-oracle',
  'packages/cip-ledger',
  'packages/civic-ledger',
  'packages/institutional-score',
  'packages/skyrey-exchange-coin',
  'packages/civic-mint',
] as const;

const ALLOWED_SUBJECT_KINDS = new Set(['PUBLIC_AUTHORITY', 'INSTITUTION', 'JURISDICTION']);

const CIVIC_INSTRUMENT_FIELD_RE =
  /\b(civicMeasure|lensOutput|subjectScore|countryScore|civic_score|country_score|measureRef|lensRef|scoreRef|civicLens|institutionScore)\s*[?!]?\s*:/;

const DISALLOWED_SUBJECT_KIND_RE = /\b(PERSON|HUMAN|INDIVIDUAL|CITIZEN|PRIVATE_PERSON)\b/;

const IDENTITY_FIELD_RE =
  /\b(actorId|personId|userId|humanId|identityId|sunreyIdentity|customerId|principalId|identityRef)\b/;

const BALLOT_REWARD_FIELD_RE =
  /\b(ballotId|ballotRef|rewardId|rewardRef|verificationBallot|skyreyReward|rewardAllocation|ballotHash)\b/;

const VERIFICATION_IDENTITY_FIELD_RE =
  /\b(account|accountId|user|userId|email|phone|kyc|device|deviceId|wallet|walletAddress|address|name)\b\s*[?!]?\s*:/;

const VERIFICATION_PSEUDONYM_BALLOT_FIELD_RE =
  /\b(pseudonym|epochPseudonym|ballot|ballotId|rating)\b\s*[?!]?\s*:/;

const ASSET_COUNT_CAP_RE =
  /\b(MAX_NATIVE_ASSETS|MAX_PROTOCOL_NATIVE|NATIVE_ASSET_COUNT_CAP|ONLY_TWO_NATIVE_COINS|THREE_NATIVE_ASSETS_FORBIDDEN)\b/;

const ASSET_COUNT_CAP_PHRASE_RE =
  /only\s+(two|2)\s+(protocol[- ]?)?native\s+(asset|coin)s?|no\s+more\s+than\s+(two|2)\s+native|maximum\s+of\s+(two|2)\s+protocol[- ]?native/i;

const IMPORT_SPEC_RE =
  /(?:from\s+['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|require\s*\(\s*['"]([^'"]+)['"]\s*\))/;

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
    } else if (entry.endsWith('.rs')) {
      out.push(full);
    }
  }
  return out;
}

function finding(rule: string, file: string, line: number, message: string): Finding {
  return { rule, file, line, message };
}

function stripComments(line: string): string {
  return line.replace(/\/\/.*$/, '');
}

function isTestOrFixture(rel: string): boolean {
  return (
    /\.test\.ts$/.test(rel) ||
    /\.type-test\.ts$/.test(rel) ||
    /\/__tests__\//.test(rel) ||
    rel.startsWith('tools/architectural-linter/fixtures/') ||
    /fixtures\.ts$/.test(rel) ||
    /packages\/civic-integrity\/src\/measures\/fixtures\//.test(rel) ||
    /packages\/civic-integrity\/tests\//.test(rel)
  );
}

const TESTIMONY_PKG_PREFIX = `${CIVIC_PKG}/src/testimony/`;

const TESTIMONY_SCORE_MONEY_BLIND_FORBIDDEN = [
  '/measures',
  '/reward',
  '/emission',
  '/api/',
  'sunrey-exchange',
  '/skyrey/',
  '/native-assets/',
] as const;

function importViolatesTestimonyIsolation(spec: string): boolean {
  const normalized = spec.replace(/\\/g, '/');
  return TESTIMONY_SCORE_MONEY_BLIND_FORBIDDEN.some((marker) => normalized.includes(marker));
}

function importViolatesTestimonyPlaintextBoundary(rel: string, spec: string): boolean {
  if (rel.startsWith(TESTIMONY_PKG_PREFIX)) {
    return false;
  }
  const normalized = spec.replace(/\\/g, '/');
  return normalized.includes('/testimony/plaintext') || normalized.includes('testimony/plaintext.ts');
}

const MEASURE_FORBIDDEN_FIELD_NAMES = ['rank', 'score', 'index', 'rating', 'grade'] as const;

function isRustScoreBlindEmissionCrate(rel: string): boolean {
  const p = rel.replaceAll('\\', '/');
  return (
    p.startsWith('packages/sunrey-chain/rust/crates/native-assets/') ||
    p.startsWith('packages/sunrey-chain/rust/crates/fees/') ||
    p.startsWith('packages/sunrey-chain/rust/crates/rpc/') ||
    p.startsWith('packages/sunrey-chain/rust/crates/execution/')
  );
}

function isWiseDeterministicSortPath(rel: string): boolean {
  const p = rel.replaceAll('\\', '/');
  if (p.startsWith('packages/sunrey-chain/src/native-assets/')) {
    return true;
  }
  if (p.startsWith('packages/sunrey-chain/src/skyrey/')) {
    return true;
  }
  if (p.startsWith('packages/civic-integrity/src/emission/')) {
    return true;
  }
  return false;
}

function isTypeScriptEmissionSettlementModule(rel: string): boolean {
  const p = rel.replaceAll('\\', '/');
  if (p.startsWith('packages/sunrey-chain/src/skyrey/emission/')) {
    return true;
  }
  if (p.startsWith('packages/sunrey-chain/src/skyrey/settlement/')) {
    return true;
  }
  if (p.includes('/skyrey/') && QUANTITY_PATH_SEGMENTS.test(p)) {
    return true;
  }
  return false;
}

function isScoreBlindnessPath(rel: string): boolean {
  const p = rel.replaceAll('\\', '/');
  if (p.startsWith('packages/civic-integrity/src/gate/')) {
    return true;
  }
  if (p.startsWith('packages/civic-integrity/src/verification/')) {
    return true;
  }
  if (p.startsWith('packages/civic-integrity/src/privacy/')) {
    return true;
  }
  if (p.startsWith('packages/civic-integrity/src/claim-engine/')) {
    return true;
  }
  if (p.startsWith('packages/civic-integrity/src/api/skyrey-chain')) {
    return true;
  }
  if (p.startsWith('packages/civic-integrity/src/api/canonical-json')) {
    return true;
  }
  if (p.startsWith('packages/civic-integrity/src/emission/')) {
    return true;
  }
  if (p.startsWith('packages/civic-integrity/src/reward/')) {
    return true;
  }
  if (p.startsWith('packages/civic-integrity/src/api/')) {
    return true;
  }
  if (p.startsWith('packages/civic-integrity/src/evidence/')) {
    return true;
  }
  if (p.startsWith('packages/civic-integrity/src/testimony/')) {
    return true;
  }
  if (p.startsWith('packages/sunrey-chain/rust/crates/')) {
    return true;
  }
  if (p.startsWith('packages/sunrey-exchange/')) {
    return true;
  }
  if (p.startsWith('packages/custody/')) {
    return true;
  }
  if (p.startsWith('packages/sunrey-chain/src/wallet/')) {
    return true;
  }
  if (p.startsWith('packages/sunrey-chain/src/native-assets/')) {
    return true;
  }
  if (p.startsWith('packages/sunrey-chain/src/economics/')) {
    return true;
  }
  if (isRustScoreBlindEmissionCrate(p)) {
    return true;
  }
  if (isTypeScriptEmissionSettlementModule(p)) {
    return true;
  }
  if (p.includes('/emission/') && p.startsWith('packages/sunrey-chain/')) {
    return true;
  }
  return false;
}

function stripQuotedStrings(line: string): string {
  return line.replace(/'([^'\\]|\\.)*'/g, "''").replace(/"([^"\\]|\\.)*"/g, '""');
}

function lineUsesForbiddenI1Identifier(line: string): boolean {
  const scrubbed = stripQuotedStrings(line);
  if (/\b\w*(lens|score)\w*\b/i.test(scrubbed)) {
    return true;
  }
  if (/\b\w*measure\w*\b/i.test(scrubbed) && !/\bmeasurement\w*/i.test(scrubbed)) {
    return true;
  }
  return /\b(lens|measure|score)_[a-zA-Z0-9_]+\b/i.test(scrubbed);
}

function isRustI1IdentifierPath(rel: string): boolean {
  const p = rel.replaceAll('\\', '/');
  if (p.includes('/native-assets/src/emission/')) {
    return true;
  }
  if (p.includes('/native-assets/src/') && /skyrey_settlement|emit_epoch|civic_settlement/i.test(p)) {
    return true;
  }
  if (p.includes('/fees/src/') && /skyrey/i.test(p)) {
    return true;
  }
  if (p.includes('/rpc/') && /skyrey|emit_epoch|emit-epoch/i.test(p)) {
    return true;
  }
  if (p.includes('/execution/src/') && /skyrey|emit_epoch|settlement/i.test(p)) {
    return true;
  }
  return false;
}

const QUANTITY_PATH_SEGMENTS =
  /\/(gate|emission|settlement|clearing|reward)(\/|$)/;

function isCipQuantitySensitivePath(rel: string): boolean {
  const p = rel.replaceAll('\\', '/');
  if (p.startsWith(CIVIC_PKG) && QUANTITY_PATH_SEGMENTS.test(p)) {
    return true;
  }
  if (p.startsWith('packages/sunrey-chain/src/economics/') && QUANTITY_PATH_SEGMENTS.test(p)) {
    return true;
  }
  if (p.startsWith('packages/sunrey-chain/src/native-assets/') && QUANTITY_PATH_SEGMENTS.test(p)) {
    return true;
  }
  if (p.startsWith('packages/sunrey-exchange/') && QUANTITY_PATH_SEGMENTS.test(p)) {
    return true;
  }
  if (p.startsWith('packages/custody/') && QUANTITY_PATH_SEGMENTS.test(p)) {
    return true;
  }
  if (p.startsWith('packages/sunrey-chain/rust/crates/native-assets/') && QUANTITY_PATH_SEGMENTS.test(p)) {
    return true;
  }
  return false;
}

function isExchangeInstrumentPath(rel: string): boolean {
  const p = rel.replaceAll('\\', '/');
  if (!p.startsWith('packages/sunrey-exchange/')) {
    return false;
  }
  return /listing|instrument|market/i.test(p);
}

function isTestimonyModulePath(rel: string): boolean {
  return rel.replaceAll('\\', '/').startsWith(`${CIVIC_PKG}/src/testimony/`);
}

function importViolatesTestimonyMoneyBlind(spec: string): boolean {
  const normalized = spec.replaceAll('\\', '/');
  if (normalized.includes('/measures') || /@solstice\/civic-integrity\/measures/.test(normalized)) {
    return true;
  }
  if (/\/(reward|emission)\b/.test(normalized)) {
    return true;
  }
  if (normalized.includes('/testimony') && normalized.includes('/api')) {
    return true;
  }
  if (/@solstice\/civic-integrity\/api/.test(normalized)) {
    return true;
  }
  if (
    normalized.includes('sunrey-exchange') ||
    (normalized.includes('sunrey-chain') && /skyrey|voucher|native-asset/i.test(normalized))
  ) {
    return true;
  }
  return false;
}

function importIsTestimonyPlaintext(spec: string): boolean {
  const normalized = spec.replaceAll('\\', '/');
  return normalized.includes('testimony/plaintext') || normalized.includes('testimony\\plaintext');
}

function importViolatesScoreBlindness(spec: string): boolean {
  const normalized = spec.replaceAll('\\', '/');
  if (normalized.includes('civic-integrity') && normalized.includes('/measures')) {
    return true;
  }
  if (/@solstice\/civic-integrity\/measures/.test(normalized)) {
    return true;
  }
  const segments = normalized.split('/');
  for (const segment of segments) {
    if (segment === 'lens' || segment === 'measure' || segment === 'score') {
      return true;
    }
    if (/^(lens|measure|score)\.(ts|js)$/.test(segment)) {
      return true;
    }
  }
  return false;
}

function loadDenylist(root: string): readonly string[] {
  const abs = join(root, DENYLIST_REL);
  if (!existsSync(abs)) {
    return [];
  }
  const source = readFileSync(abs, 'utf8');
  const fields: string[] = [];
  for (const match of source.matchAll(/'([a-zA-Z][a-zA-Z0-9]*)'/g)) {
    const name = match[1]!;
    if (name !== 'as' && name !== 'const') {
      fields.push(name);
    }
  }
  return fields;
}

function parseImportSpecs(line: string): string[] {
  const specs: string[] = [];
  let match: RegExpExecArray | null;
  const re = new RegExp(IMPORT_SPEC_RE.source, 'g');
  while ((match = re.exec(line)) !== null) {
    const spec = match[1] ?? match[2] ?? match[3];
    if (spec) {
      specs.push(spec);
    }
  }
  return specs;
}

function isTestimonyPath(rel: string): boolean {
  return rel.replaceAll('\\', '/').startsWith(`${CIVIC_PKG}/src/testimony/`);
}

const TESTIMONY_FORBIDDEN_IMPORT_RE =
  /\/src\/(measures|reward|emission|api)\/|@solstice\/civic-integrity\/(measures|api)/;

function gateDecisionConstructorLine(line: string): boolean {
  const trimmed = stripComments(line).trim();
  return (
    /\bexport\s+function\s+GateDecision\s*\(/.test(trimmed) ||
    /\bfunction\s+GateDecision\s*\(/.test(trimmed) ||
    /\bexport\s+function\s+issueGateDecision\s*\(/.test(trimmed) ||
    /\bfunction\s+issueGateDecision\s*\(/.test(trimmed) ||
    /\bclass\s+GateDecision\b/.test(trimmed)
  );
}

export function lintSkyReyCipSource(rel: string, source: string, root: string): Finding[] {
  const posix = rel.replaceAll('\\', '/');
  if (isTestOrFixture(posix)) {
    return [];
  }

  const findings: Finding[] = [];
  const denylist = loadDenylist(root);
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

    const i1ImportScope = isScoreBlindnessPath(posix);

    if (isTestimonyModulePath(posix) && (line.includes('import ') || line.includes('require('))) {
      for (const spec of parseImportSpecs(line)) {
        if (importViolatesTestimonyMoneyBlind(spec)) {
          findings.push(
            finding(
              'cip-p10-testimony-money-blind-import',
              posix,
              lineNo,
              `P10 testimony plane must not import measures, rewards, emission, API, or SkyRey coin paths ('${spec}')`,
            ),
          );
        }
      }
    }

    if (
      !isTestimonyModulePath(posix) &&
      !isTestOrFixture(posix) &&
      (line.includes('import ') || line.includes('require('))
    ) {
      for (const spec of parseImportSpecs(line)) {
        if (importIsTestimonyPlaintext(spec)) {
          findings.push(
            finding(
              'cip-p10-testimony-plaintext-import',
              posix,
              lineNo,
              `Testimony plaintext types are only importable inside src/testimony ('${spec}')`,
            ),
          );
        }
      }
    }

    if (
      !posix.includes('/testimony/fixtures/') &&
      !isTestOrFixture(posix) &&
      line.includes('createDeterministicRandomBytesPort')
    ) {
      findings.push(
        finding(
          'cip-p10-deterministic-random-bytes',
          posix,
          lineNo,
          'createDeterministicRandomBytesPort is only allowed under src/testimony/fixtures/ or tests',
        ),
      );
    }

    if (i1ImportScope && (line.includes('import ') || line.includes('require(') || line.includes('use '))) {
      for (const spec of parseImportSpecs(line)) {
        if (importViolatesScoreBlindness(spec)) {
          findings.push(
            finding(
              'cip-i1-score-blindness-import',
              posix,
              lineNo,
              `CIP I1: score-blind path must not import civic measures, lens, measure, or score modules ('${spec}')`,
            ),
          );
        }
      }
      const rustUse = line.match(/^\s*use\s+([a-zA-Z0-9_:]+)/);
      if (rustUse) {
        const spec = rustUse[1]!;
        const normalizedUse = spec.replace(/::/g, '/');
        if (
          importViolatesScoreBlindness(normalizedUse) ||
          /\/measures\b|\/lens\b|\/score\b/i.test(normalizedUse)
        ) {
          findings.push(
            finding(
              'cip-i1-score-blindness-import',
              posix,
              lineNo,
              `CIP I1: score-blind path must not import civic measures, lens, measure, or score modules ('${spec}')`,
            ),
          );
        }
      }
    }

    const i1IdentifierScope =
      isRustI1IdentifierPath(posix) || isTypeScriptEmissionSettlementModule(posix);
    if (i1IdentifierScope && lineUsesForbiddenI1Identifier(line)) {
      findings.push(
        finding(
          'cip-i1-score-blindness-identifier',
          posix,
          lineNo,
          'CIP I1: emission/settlement paths must not reference identifiers containing lens, measure, or score',
        ),
      );
    }

    if (isExchangeInstrumentPath(posix) && CIVIC_INSTRUMENT_FIELD_RE.test(line)) {
      findings.push(
        finding(
          'cip-i1-score-blindness-instrument-field',
          posix,
          lineNo,
          'CIP I1: Exchange listing/instrument/market types must not reference civic measures or scores',
        ),
      );
    }

    if (isTestimonyPath(posix) && (line.includes('import ') || line.includes('from '))) {
      for (const spec of parseImportSpecs(line)) {
        const normalized = spec.replace(/\\/g, '/');
        if (
          TESTIMONY_FORBIDDEN_IMPORT_RE.test(normalized) ||
          /skyrey-coin|voucher|exchange/i.test(normalized)
        ) {
          findings.push(
            finding(
              'cip-p10-testimony-score-money-blind-import',
              posix,
              lineNo,
              `P10.1: testimony plane must not import measures, reward, emission, civic API, coin, voucher, or Exchange modules ('${spec}')`,
            ),
          );
        }
      }
    }

    if (!isTestimonyPath(posix) && !isTestOrFixture(posix) && (line.includes('import ') || line.includes('from '))) {
      for (const spec of parseImportSpecs(line)) {
        if (/\/testimony\/plaintext(?:\.ts)?$/.test(spec) || spec.endsWith('/testimony/plaintext.ts')) {
          findings.push(
            finding(
              'cip-p10-testimony-plaintext-import',
              posix,
              lineNo,
              'P10.1: testimony plaintext types must not be imported outside src/testimony',
            ),
          );
        }
      }
    }

    if (
      !isTestOrFixture(posix) &&
      !isTestimonyPath(posix) &&
      (line.includes('markTestimonyDeterministicRandomPort') ||
        line.includes('TESTIMONY_DETERMINISTIC_RANDOM_BRAND'))
    ) {
      findings.push(
        finding(
          'cip-p10-1-testimony-deterministic-random',
          posix,
          lineNo,
          'P10.1: deterministic testimony randomness port is fixture-only',
        ),
      );
    }
    if (posix.startsWith(`${CIVIC_PKG}/src/measures/`)) {
      for (const fieldName of MEASURE_FORBIDDEN_FIELD_NAMES) {
        const fieldPat = new RegExp(`\\b${fieldName}\\s*[?!]?\\s*:`, 'i');
        if (fieldPat.test(line)) {
          findings.push(
            finding(
              'cip-i4-measure-forbidden-field',
              posix,
              lineNo,
              `CIP I4: measure types must not declare field '${fieldName}' (use gap, interval, coverage)`,
            ),
          );
        }
      }
    }

    if (posix.startsWith(`${CIVIC_PKG}/src/testimony/`)) {
      for (const spec of parseImportSpecs(line)) {
        if (
          /\/measures\b|\/reward\b|\/emission\b|\/api\b|src\/measures|src\/reward|src\/emission|src\/api/i.test(
            spec,
          )
        ) {
          findings.push(
            finding(
              'p10-1-testimony-score-money-blind',
              posix,
              lineNo,
              'P10.1: testimony vault must not import measures, reward, emission, or API modules',
            ),
          );
        }
      }
    }

    if (
      posix.startsWith(`${CIVIC_PKG}/`) &&
      !posix.startsWith(`${CIVIC_PKG}/src/testimony/`) &&
      !isTestOrFixture(posix)
    ) {
      for (const spec of parseImportSpecs(line)) {
        if (
          spec.includes('testimony/plaintext-types') ||
          spec.includes('src/testimony/plaintext-types')
        ) {
          findings.push(
            finding(
              'p10-1-testimony-plaintext-import',
              posix,
              lineNo,
              'P10.1: testimony plaintext types must not be imported outside src/testimony',
            ),
          );
        }
      }
    }

    if (posix.startsWith(`${CIVIC_PKG}/src/`) && !posix.endsWith('/denylist.ts')) {
      for (const field of denylist) {
        const fieldPat = new RegExp(`\\b${field}\\s*[?!]?\\s*:`);
        if (fieldPat.test(line)) {
          findings.push(
            finding(
              'cip-i2-political-field-denylist',
              posix,
              lineNo,
              `CIP I2: exported civic graph must not declare denylisted field '${field}'`,
            ),
          );
        }
      }
      if (/type\s+\w*Subject\w*\s*=/.test(line) && DISALLOWED_SUBJECT_KIND_RE.test(line)) {
        findings.push(
          finding(
            'cip-i2-subject-kind',
            posix,
            lineNo,
            'CIP I2: civic subjects must be PUBLIC_AUTHORITY, INSTITUTION, or JURISDICTION only',
          ),
        );
      }
      const kindLiteral = line.match(/'([A-Z_]+)'/g);
      if (kindLiteral && /Subject|SUBJECT|kind/i.test(line)) {
        for (const lit of kindLiteral) {
          const value = lit.slice(1, -1);
          if (
            value.includes('SUBJECT') ||
            value === 'PUBLIC_AUTHORITY' ||
            value === 'INSTITUTION' ||
            value === 'JURISDICTION'
          ) {
            if (!ALLOWED_SUBJECT_KINDS.has(value) && /_/.test(value) && value.length > 3) {
              if (DISALLOWED_SUBJECT_KIND_RE.test(value)) {
                findings.push(
                  finding(
                    'cip-i2-subject-kind',
                    posix,
                    lineNo,
                    `CIP I2: disallowed civic subject kind '${value}'`,
                  ),
                );
              }
            }
          }
        }
      }
    }

    if (
      posix.startsWith(`${CIVIC_PKG}/src/`) &&
      !posix.includes('/src/gate/') &&
      gateDecisionConstructorLine(line)
    ) {
      findings.push(
        finding(
          'cip-i5-gate-decision-constructor',
          posix,
          lineNo,
          'CIP I5: GateDecision constructor is allowed only under packages/civic-integrity/src/gate/',
        ),
      );
    }

    if (posix.startsWith(`${CIVIC_PKG}/src/claim-engine/`) && line.includes('import ')) {
      for (const spec of parseImportSpecs(line)) {
        if (spec.includes('/gate') || spec.endsWith('/gate') || spec.includes('@solstice/civic-integrity/gate')) {
          findings.push(
            finding(
              'cip-i5-claim-engine-gate-import',
              posix,
              lineNo,
              'CIP I5: claim-engine must not import from src/gate/',
            ),
          );
        }
      }
    }

    if (
      posix.startsWith(`${CIVIC_PKG}/src/claim-engine/`) &&
      !isTestOrFixture(posix) &&
      /\.status\s*=/.test(line)
    ) {
      findings.push(
        finding(
          'cip-i5-claim-engine-status-mutation',
          posix,
          lineNo,
          'CIP I5: claim-engine must not assign claim.status directly; use intake transitions',
        ),
      );
    }

    if (isWiseDeterministicSortPath(posix) && /\.localeCompare\s*\(/.test(line)) {
      findings.push(
        finding(
          'skyrey-wise-deterministic-sort',
          posix,
          lineNo,
          'WISE paths must compare ASCII epoch labels with < and >, not localeCompare',
        ),
      );
    }
    if (isWiseDeterministicSortPath(posix) && /\bIntl\.Collator\b/.test(line)) {
      findings.push(
        finding(
          'skyrey-wise-deterministic-sort',
          posix,
          lineNo,
          'WISE paths must not use Intl.Collator (use byte-order ASCII comparisons)',
        ),
      );
    }

    if (posix.startsWith(TESTIMONY_PKG_PREFIX) && line.includes('import ')) {
      for (const spec of parseImportSpecs(line)) {
        if (importViolatesTestimonyIsolation(spec)) {
          findings.push(
            finding(
              'cip-p10-testimony-score-money-blind',
              posix,
              lineNo,
              `P10.1: testimony plane must not import score, coin, emission, reward, API, or Exchange modules ('${spec}')`,
            ),
          );
        }
      }
    }

    if (line.includes('import ')) {
      for (const spec of parseImportSpecs(line)) {
        if (importViolatesTestimonyPlaintextBoundary(posix, spec)) {
          findings.push(
            finding(
              'cip-p10-testimony-plaintext-boundary',
              posix,
              lineNo,
              `P10.1: testimony plaintext types must not be imported outside src/testimony/ ('${spec}')`,
            ),
          );
        }
      }
    }

    if (isCipQuantitySensitivePath(posix)) {
      if (/\bparseFloat\s*\(/.test(line) || /\bMath\.random\s*\(/.test(line)) {
        findings.push(
          finding(
            'cip-i6-no-float-or-random',
            posix,
            lineNo,
            'CIP I6: gate/emission/settlement/clearing/reward paths forbid parseFloat and Math.random',
          ),
        );
      }
      if (/(?<![.\w])\d+\.\d+(?![.\w])/.test(line) && !/schemaVersion|version\s*[=:]/.test(line)) {
        findings.push(
          finding(
            'cip-i6-no-float-or-random',
            posix,
            lineNo,
            'CIP I6: quantity paths forbid floating-point literals',
          ),
        );
      }
      if (
        /\bNumber\s*\(/.test(line) &&
        /amount|quantity|minor|reward|fee|price|clearing|settlement/i.test(line)
      ) {
        findings.push(
          finding(
            'cip-i6-no-float-or-random',
            posix,
            lineNo,
            'CIP I6: quantity paths forbid Number() coercion on amounts',
          ),
        );
      }
    }

    if (
      !posix.startsWith('docs/architecture/chunk-41') &&
      !posix.endsWith('chunk-41-dual-native-assets.md')
    ) {
      if (ASSET_COUNT_CAP_RE.test(line)) {
        findings.push(
          finding(
            'cip-no-native-asset-count-cap',
            posix,
            lineNo,
            'CIP: native asset count must not be capped in code or docs',
          ),
        );
      }
      if (ASSET_COUNT_CAP_PHRASE_RE.test(line) && !posix.startsWith('docs/architecture/historical/')) {
        findings.push(
          finding(
            'cip-no-native-asset-count-cap',
            posix,
            lineNo,
            'CIP: prose must not limit protocol-native asset cardinality',
          ),
        );
      }
    }
  }

  if (posix.startsWith(`${CIVIC_PKG}/src/`)) {
    findings.push(...lintCivicUnlinkability(posix, source));
  }

  if (posix.startsWith(`${CIVIC_PKG}/src/verification/`) && !isTestOrFixture(posix)) {
    findings.push(...lintCivicVerificationIdentityField(posix, source));
  }

  return findings;
}

function lintCivicVerificationIdentityField(rel: string, source: string): Finding[] {
  const findings: Finding[] = [];
  const blocks = source.split(/export\s+(?:type|interface)\s+/);
  for (let i = 1; i < blocks.length; i += 1) {
    const block = blocks[i]!;
    const nameEnd = block.indexOf('=');
    const braceEnd = block.indexOf('{');
    const splitAt = nameEnd >= 0 ? nameEnd : braceEnd;
    if (splitAt < 0) {
      continue;
    }
    const body = block.slice(splitAt);
    const close = body.indexOf('};');
    const slice = close >= 0 ? body.slice(0, close + 2) : body.slice(0, 400);
    const hasIdentity = VERIFICATION_IDENTITY_FIELD_RE.test(slice);
    const hasSensitive = VERIFICATION_PSEUDONYM_BALLOT_FIELD_RE.test(slice);
    if (hasIdentity && hasSensitive) {
      const typeName = block.slice(0, splitAt).trim().split(/[<{]/)[0]?.trim() ?? 'type';
      findings.push(
        finding(
          'cip-i3-verification-identity-field',
          rel,
          1,
          `CIP I3: '${typeName}' in src/verification must not combine identity-like and pseudonym/ballot/rating fields`,
        ),
      );
    }
  }
  return findings;
}

const EXPORT_FROM_RE = /export\s+(?:\*|\{[^}]*\})\s+from\s+['"]([^'"]+)['"]/g;

function collectModuleImportSpecs(source: string): string[] {
  const specs: string[] = [];
  for (const line of source.split(/\r?\n/)) {
    if (!line.includes('import ') && !line.includes('require(')) {
      const exportRe = new RegExp(EXPORT_FROM_RE.source, 'g');
      let exportMatch: RegExpExecArray | null;
      while ((exportMatch = exportRe.exec(line)) !== null) {
        const spec = exportMatch[1];
        if (spec) {
          specs.push(spec);
        }
      }
      continue;
    }
    specs.push(...parseImportSpecs(line));
  }
  return specs;
}

function resolveTsModulePath(root: string, fromRel: string, spec: string): string | null {
  const normalized = spec.replaceAll('\\', '/');
  if (normalized.startsWith('node:') || normalized.startsWith('@solstice/domain')) {
    return null;
  }
  let candidate: string;
  if (normalized.startsWith('@solstice/civic-integrity/')) {
    const sub = normalized.slice('@solstice/civic-integrity/'.length);
    candidate = join(root, CIVIC_PKG, 'src', sub);
  } else if (normalized.startsWith('@solstice/civic-integrity')) {
    candidate = join(root, CIVIC_PKG, 'src', 'index.ts');
  } else if (normalized.startsWith('.')) {
    candidate = join(root, dirname(fromRel), spec);
  } else if (normalized.includes('civic-integrity') && normalized.includes('measures')) {
    return join(root, CIVIC_PKG, 'src/measures/index.ts');
  } else {
    return null;
  }
  if (!candidate.endsWith('.ts')) {
    if (existsSync(`${candidate}.ts`)) {
      candidate = `${candidate}.ts`;
    } else if (existsSync(join(candidate, 'index.ts'))) {
      candidate = join(candidate, 'index.ts');
    } else {
      return null;
    }
  }
  const rel = relative(root, candidate).replaceAll('\\', '/');
  return existsSync(candidate) ? rel : null;
}

function pathReachesMeasures(rel: string): boolean {
  const p = rel.replaceAll('\\', '/');
  return p.includes(`${CIVIC_PKG}/src/measures/`) || p.endsWith(`${CIVIC_PKG}/src/measures/index.ts`);
}

function lintScoreBlindTransitiveMeasuresImports(root: string): Finding[] {
  const findings: Finding[] = [];
  const filesToScan: string[] = [];

  const collectScoreBlindTs = (dir: string, prefix: string) => {
    if (!existsSync(dir)) {
      return;
    }
    for (const file of walk(dir)) {
      const rel = relative(root, file).replaceAll('\\', '/');
      if (isTestOrFixture(rel)) {
        continue;
      }
      if (isScoreBlindnessPath(rel)) {
        filesToScan.push(rel);
      }
    }
  };

  collectScoreBlindTs(join(root, CIVIC_PKG, 'src'), CIVIC_PKG);
  for (const dir of [
    join(root, 'packages/sunrey-exchange'),
    join(root, 'packages/custody'),
    join(root, 'packages/sunrey-chain/src'),
    join(root, 'packages/sunrey-chain/rust/crates'),
  ]) {
    collectScoreBlindTs(dir, '');
  }

  const sourceCache = new Map<string, string>();
  const loadSource = (rel: string): string => {
    const cached = sourceCache.get(rel);
    if (cached !== undefined) {
      return cached;
    }
    const text = readFileSync(join(root, rel), 'utf8');
    sourceCache.set(rel, text);
    return text;
  };

  for (const entry of filesToScan) {
    const visited = new Set<string>();
    const queue = [entry];
  drain:
    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current)) {
        continue;
      }
      visited.add(current);
      if (pathReachesMeasures(current)) {
        findings.push(
          finding(
            'cip-i1-score-blindness-import',
            entry,
            1,
            `CIP I1: score-blind path transitively reaches src/measures via import graph (through '${current}')`,
          ),
        );
        continue drain;
      }
      const source = loadSource(current);
      for (const spec of collectModuleImportSpecs(source)) {
        if (importViolatesScoreBlindness(spec)) {
          findings.push(
            finding(
              'cip-i1-score-blindness-import',
              entry,
              1,
              `CIP I1: score-blind path must not import civic measures ('${spec}' in '${current}')`,
            ),
          );
          continue drain;
        }
        const resolved = resolveTsModulePath(root, current, spec);
        if (resolved && !visited.has(resolved)) {
          queue.push(resolved);
        }
      }
    }
  }

  return findings;
}

const TESTIMONY_SRC = `${CIVIC_PKG}/src/testimony`;

function importSpecTargetsTestimony(spec: string): boolean {
  return (
    spec.includes('/testimony') ||
    spec === '@solstice/civic-integrity/testimony' ||
    spec.endsWith('/testimony/index.ts')
  );
}

/**
 * Wave 11: read-only assurance code (fuzz targets, capability lock proof) may import the vault's
 * public entry point, never a deep testimony module. Every vault entry point stays gated by
 * assertTestimonyVaultUsable, so this exposes no plaintext path.
 */
function assuranceImportsTestimonyEntryPoint(posix: string, spec: string): boolean {
  if (!posix.startsWith(`${CIVIC_PKG}/src/assurance/`)) return false;
  const n = spec.replaceAll('\\', '/');
  return n === '@solstice/civic-integrity/testimony' || /^(\.\.\/)+testimony\/index\.ts$/.test(n);
}

function testimonyImportViolatesScoreBlind(spec: string): boolean {
  const n = spec.replaceAll('\\', '/');
  return (
    /\/measures\b|\/reward\b|\/emission\b|\/src\/api\b|@solstice\/civic-integrity\/api/.test(n) ||
    /sunrey-exchange|skyrey.*coin|blind.?voucher/i.test(n)
  );
}

/** Wave 10 P10.1: testimony vault is score-blind and money-blind. */
export function lintTestimonyVaultP101(rel: string, source: string): Finding[] {
  const posix = rel.replaceAll('\\', '/');
  if (isTestOrFixture(posix)) {
    return [];
  }
  const findings: Finding[] = [];
  const lines = source.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const lineNo = i + 1;
    const line = stripComments(lines[i] ?? '');
    if (!line.includes('import ') && !line.includes('require(')) {
      continue;
    }
    for (const spec of parseImportSpecs(line)) {
      if (posix.startsWith(`${TESTIMONY_SRC}/`) || posix === `${TESTIMONY_SRC}/index.ts`) {
        if (testimonyImportViolatesScoreBlind(spec)) {
          findings.push(
            finding(
              'cip-p10-1-testimony-score-blind-import',
              posix,
              lineNo,
              `P10.1: testimony vault must not import measures, reward, emission, API, or SkyRey coin paths ('${spec}')`,
            ),
          );
        }
      } else if (
        posix.startsWith(`${CIVIC_PKG}/src/`) &&
        !posix.startsWith(`${TESTIMONY_SRC}/`) &&
        posix !== `${TESTIMONY_SRC}/index.ts`
      ) {
        if (importSpecTargetsTestimony(spec) && !assuranceImportsTestimonyEntryPoint(posix, spec)) {
          findings.push(
            finding(
              'cip-p10-1-testimony-plaintext-boundary',
              posix,
              lineNo,
              `P10.1: only src/testimony may import testimony plaintext modules ('${spec}')`,
            ),
          );
        }
      }
    }
  }
  return findings;
}

function lintCivicUnlinkability(rel: string, source: string): Finding[] {
  const findings: Finding[] = [];
  const blocks = source.split(/export\s+(?:type|interface)\s+/);
  for (let i = 1; i < blocks.length; i += 1) {
    const block = blocks[i]!;
    const nameEnd = block.indexOf('=');
    const braceEnd = block.indexOf('{');
    const splitAt = nameEnd >= 0 ? nameEnd : braceEnd;
    if (splitAt < 0) {
      continue;
    }
    const body = block.slice(splitAt);
    const close = body.indexOf('};');
    const slice = close >= 0 ? body.slice(0, close + 2) : body.slice(0, 400);
    const hasIdentity = IDENTITY_FIELD_RE.test(slice);
    const hasBallot = BALLOT_REWARD_FIELD_RE.test(slice);
    if (hasIdentity && hasBallot) {
      const typeName = block.slice(0, splitAt).trim().split(/[<{]/)[0]?.trim() ?? 'type';
      findings.push(
        finding(
          'cip-i3-identity-ballot-unlinkability',
          rel,
          1,
          `CIP I3: '${typeName}' must not combine SunRey identity and ballot/reward references`,
        ),
      );
    }
  }
  return findings;
}

export function lintSkyReyCipBoundary(root: string): Finding[] {
  const findings: Finding[] = [];

  for (const rel of RESERVED_WORKSPACE_ROOTS) {
    if (existsSync(join(root, rel))) {
      findings.push(
        finding(
          'cip-adr-0053-reserved-path',
          rel,
          1,
          `ADR-0053 reserved path '${rel}' must not exist; extend canonical owners`,
        ),
      );
    }
  }

  if (!existsSync(join(root, ADR_0053_REL))) {
    findings.push(
      finding('cip-adr-0053-reserved-path', ADR_0053_REL, 1, 'ADR-0053 SkyRey / CIP architecture decision record is missing'),
    );
  }

  const civicRoot = join(root, CIVIC_PKG, 'src');
  if (existsSync(civicRoot)) {
    for (const file of walk(civicRoot)) {
      const rel = relative(root, file).replaceAll('\\', '/');
      const source = readFileSync(file, 'utf8');
      findings.push(...lintSkyReyCipSource(rel, source, root));
      findings.push(...lintTestimonyVaultP101(rel, source));
    }
  }

  const scanRoots = [
    join(root, 'packages/sunrey-exchange'),
    join(root, 'packages/custody'),
    join(root, 'packages/sunrey-chain/src/wallet'),
    join(root, 'packages/sunrey-chain/src/native-assets'),
    join(root, 'packages/sunrey-chain/src/economics'),
    join(root, 'packages/sunrey-chain/src/skyrey'),
    join(root, 'packages/sunrey-chain/rust/crates/native-assets'),
    join(root, 'packages/sunrey-chain/rust/crates/fees'),
    join(root, 'packages/sunrey-chain/rust/crates/rpc'),
  ];
  for (const dir of scanRoots) {
    if (!existsSync(dir)) {
      continue;
    }
    for (const file of walk(dir)) {
      const rel = relative(root, file).replaceAll('\\', '/');
      const source = readFileSync(file, 'utf8');
      findings.push(...lintSkyReyCipSource(rel, source, root));
    }
  }

  for (const file of walk(join(root, 'packages/sunrey-chain/src'))) {
    const rel = relative(root, file).replaceAll('\\', '/');
    if (!rel.includes('/emission/')) {
      continue;
    }
    const source = readFileSync(file, 'utf8');
    findings.push(...lintSkyReyCipSource(rel, source, root));
  }

  const assetCapScanRoots = [
    join(root, 'packages/sunrey-chain'),
    join(root, 'packages/sunrey-exchange'),
    join(root, 'docs/architecture'),
    join(root, 'docs/economics'),
  ];
  for (const dir of assetCapScanRoots) {
    if (!existsSync(dir)) {
      continue;
    }
    for (const file of walk(dir)) {
      const rel = relative(root, file).replaceAll('\\', '/');
      if (isTestOrFixture(rel) || rel.endsWith('ADR-0053-skyrey-civic-integrity-protocol.md')) {
        continue;
      }
      if (!rel.endsWith('.ts') && !rel.endsWith('.md') && !rel.endsWith('.rs')) {
        continue;
      }
      const source = readFileSync(file, 'utf8');
      for (let i = 0; i < source.split(/\r?\n/).length; i += 1) {
        const line = source.split(/\r?\n/)[i] ?? '';
        if (rel.endsWith('chunk-41-dual-native-assets.md') || rel.includes('chunk-41')) {
          continue;
        }
        if (ASSET_COUNT_CAP_RE.test(line)) {
          findings.push(
            finding(
              'cip-no-native-asset-count-cap',
              rel,
              i + 1,
              'CIP: native asset count must not be capped in code or docs',
            ),
          );
        }
        if (
          ASSET_COUNT_CAP_PHRASE_RE.test(line) &&
          !rel.startsWith('docs/architecture/historical/') &&
          !rel.endsWith('ADR-0053-skyrey-civic-integrity-protocol.md')
        ) {
          findings.push(
            finding(
              'cip-no-native-asset-count-cap',
              rel,
              i + 1,
              'CIP: prose must not limit protocol-native asset cardinality',
            ),
          );
        }
      }
    }
  }

  findings.push(...lintScoreBlindTransitiveMeasuresImports(root));

  return findings;
}