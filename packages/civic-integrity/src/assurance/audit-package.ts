/**
 * Wave 11 / P11.9 — external audit package for SkyRey (`npm run skyrey:audit-package`).
 *
 * Everything an independent auditor needs to start, as one directory with a manifest of digests:
 * the scope, a cryptography inventory generated from the code, a CycloneDX SBOM for the civic
 * packages (built by `scripts/sunrey-testnet-sbom.mjs`), the architecture and threat models, the
 * assurance evidence with digests, the findings tracker and the commands to rerun everything.
 * This is an audit *package*, not an audit: nothing here says anything has been audited.
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { checkSkyreyFindings, loadSkyreyFindings, openCriticalHighFindings, skyreyFindingsDigest } from './findings.ts';
import { reportBodyDigest } from './canonical-report.ts';

export const AUDIT_PACKAGE_SCHEMA = 'sunrey.skyrey.external_audit_package.v1' as const;
export const AUDIT_PACKAGE_DIR_REL = 'docs/assurance/skyrey-audit-package' as const;

export const AUDIT_SCOPE = Object.freeze([
  Object.freeze({
    area: 'cryptography',
    items: [
      'Wave 7 RFC 9474 participation tokens and blind reward vouchers (packages/civic-integrity/src/privacy)',
      'Exact discrete-Laplace DP sampler and lifetime budget ledger (src/privacy/dp.ts, dp-budget.ts)',
      'Wave 10 testimony envelopes: AES-256-GCM with associated data and key commitment (packages/security)',
      'Shamir 3-of-5 over GF(2^8), proactive share renewal, RFC 9162 transparency-log proofs',
      'ML-KEM-768 + X25519 hybrid envelope (packages/security/src/envelope-hybrid-kem.ts)',
    ],
  }),
  Object.freeze({
    area: 'chain-adjacent payloads',
    items: ['EvidenceAnchor civic purposes', 'SkyRey settlement anchors', 'EMIT_EPOCH', 'voucher redemption'],
  }),
  Object.freeze({
    area: 'application security',
    items: [
      'Integrity and Verification APIs (HTTP routes in the platform API service; handlers in packages/civic-integrity/src/api)',
      'Event streams (GET /v1/integrity/events)',
      'Civic explorer and its CSP (packages/sunrey-explorer)',
      'Subject-representative request signatures',
    ],
  }),
  Object.freeze({ area: 'privacy', items: ['I3: no identity–ballot or identity–reward link', 'de-anonymisation (P11.6 re-identification suite)'] }),
  Object.freeze({ area: 'invariants', items: ['I1–I7 (ADR-0053)'] }),
]);

/** Files copied by digest into the package manifest (architecture, threat models, assurance evidence). */
export const AUDIT_ARTIFACT_PATHS = Object.freeze([
  'docs/architecture/adr/ADR-0052-skyrey-third-native-asset.md',
  'docs/architecture/adr/ADR-0053-civic-integrity-protocol.md',
  'docs/architecture/adr/ADR-0055-skyrey-wave7-privacy-plane.md',
  'docs/architecture/adr/ADR-0057-skyrey-civic-api-platform.md',
  'docs/architecture/adr/ADR-0058-skyrey-threshold-testimony-vault.md',
  'docs/architecture/SKYREY_WAVE7_PRIVACY.md',
  'docs/architecture/SKYREY_WAVE8_MEASURES.md',
  'docs/architecture/SKYREY_WAVE9_API_PLATFORM.md',
  'docs/architecture/SKYREY_WAVE10_TESTIMONY_VAULT.md',
  'docs/architecture/threat-models/SKYREY_CIP_THREAT_MODEL.md',
  'docs/architecture/threat-models/SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md',
  'docs/architecture/threat-models/skyrey-threat-register.json',
  'docs/assurance/fuzz-targets.md',
  'tests/assurance/corpus/skyrey/civic-verifier-differential-v1.json',
  'tests/assurance/corpus/skyrey/regressions-v1.json',
  'docs/assurance/skyrey-formal-models.md',
  'packages/sunrey-chain/formal/registry/formal-model-registry.json',
  'docs/assurance/skyrey-performance.md',
  'docs/assurance/skyrey-performance-targets.json',
  'docs/runbooks/SKYREY_CIVIC_DISASTER_RECOVERY.md',
  'docs/assurance/skyrey-go-no-go-latest.json',
  'docs/assurance/skyrey-findings.json',
]);

export const AUDIT_RERUN_COMMANDS = Object.freeze([
  'npm ci',
  'npm run skyrey:qualify',
  'npm run skyrey:qualify:extended',
  'npm run test:fuzz-smoke',
  'npm run test:formal-smoke',
  'npm run sunrey-bench -- skyrey --profile PERF_FULL',
  'npm run skyrey:dr-drill',
  'npm run skyrey:go-no-go',
  'npm run skyrey:counsel-packs',
  'npm run skyrey:audit-package',
  '(cd packages/sunrey-chain/rust && cargo test --workspace --locked)',
]);

const CRYPTO_PATTERNS: readonly Readonly<{ primitive: string; library: string; pattern: RegExp }>[] = Object.freeze([
  { primitive: 'SHA-256', library: 'node:crypto', pattern: /createHash\(\s*['"]sha256['"]/ },
  { primitive: 'SHA-384', library: 'node:crypto', pattern: /createHash\(\s*['"]sha384['"]|sha384/ },
  { primitive: 'SHA-512', library: 'node:crypto', pattern: /createHash\(\s*['"]sha512['"]/ },
  { primitive: 'HMAC-SHA-256', library: 'node:crypto', pattern: /createHmac\(\s*['"]sha256['"]/ },
  { primitive: 'AES-256-GCM', library: 'node:crypto', pattern: /aes-256-gcm/ },
  { primitive: 'Ed25519', library: 'node:crypto', pattern: /ed25519|Ed25519|302a300506032b6570/ },
  { primitive: 'RSASSA-PSS (RFC 9474 blind signatures)', library: '@cloudflare/blindrsa-ts', pattern: /@cloudflare\/blindrsa-ts|RSABSSA|blindrsa/ },
  { primitive: 'ML-KEM-768 + X25519 hybrid KEM', library: '@noble/post-quantum', pattern: /ml_kem768_x25519|@noble\/post-quantum/ },
  { primitive: 'X25519 / Ed25519 curves', library: '@noble/curves', pattern: /@noble\/curves/ },
  { primitive: 'Hash functions', library: '@noble/hashes', pattern: /@noble\/hashes/ },
  { primitive: 'BBS signatures', library: '@digitalbazaar/bbs-signatures', pattern: /@digitalbazaar\/bbs-signatures/ },
  { primitive: 'Shamir secret sharing over GF(2^8) (0x11B)', library: 'packages/security (in-repo)', pattern: /shamirSplit|shamirCombine|gf256Mul/ },
  { primitive: 'Discrete-Laplace DP sampler', library: 'packages/civic-integrity (in-repo)', pattern: /sampleDiscreteLaplace/ },
  { primitive: 'RFC 9162 Merkle tree', library: 'packages/civic-integrity / packages/security (in-repo)', pattern: /rfc9162|testimonyLogMerkleRoot|RFC 9162/ },
]);

const RUST_CRYPTO_PATTERNS: readonly Readonly<{ primitive: string; crate: string; pattern: RegExp }>[] = Object.freeze([
  { primitive: 'SHA-256', crate: 'sha2', pattern: /\buse sha2\b|sha2::/ },
  { primitive: 'RSASSA-PSS / RSA', crate: 'rsa', pattern: /\buse rsa\b|rsa::/ },
  { primitive: 'Ed25519', crate: 'ed25519-dalek', pattern: /ed25519_dalek/ },
]);

const CRYPTO_SCAN_DIRS = Object.freeze(['packages/civic-integrity/src', 'packages/security/src', 'apps/explorer']);
const RUST_SCAN_DIRS = Object.freeze([
  'packages/sunrey-chain/rust/crates/sdk/src',
  'packages/sunrey-chain/rust/crates/native-assets/src',
  'packages/sunrey-chain/rust/crates/crypto/src',
]);

function sha256File(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function* walkFiles(dir: string, exts: RegExp): Generator<string> {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir).sort()) {
    if (name === 'node_modules' || name === 'target') continue;
    const abs = join(dir, name);
    if (statSync(abs).isDirectory()) yield* walkFiles(abs, exts);
    else if (exts.test(name)) yield abs;
  }
}

function enclosingFunction(lines: readonly string[], index: number): string {
  for (let i = index; i >= 0; i -= 1) {
    const m = /(?:export\s+)?(?:async\s+)?function\s+([A-Za-z0-9_]+)|(?:pub\s+)?fn\s+([a-z0-9_]+)|class\s+([A-Za-z0-9_]+)/.exec(lines[i]!);
    if (m) return m[1] ?? m[2] ?? m[3] ?? '(module)';
  }
  return '(module)';
}

function lockVersions(repoRoot: string): ReadonlyMap<string, string> {
  const out = new Map<string, string>();
  const lock = JSON.parse(readFileSync(join(repoRoot, 'package-lock.json'), 'utf8')) as {
    packages?: Record<string, { version?: string }>;
  };
  for (const [key, entry] of Object.entries(lock.packages ?? {})) {
    if (key.startsWith('node_modules/') && entry.version && !key.slice(13).includes('/node_modules/')) {
      out.set(key.slice(13), entry.version);
    }
  }
  const cargo = readFileSync(join(repoRoot, 'packages/sunrey-chain/rust/Cargo.lock'), 'utf8');
  for (const block of cargo.split('[[package]]').slice(1)) {
    const name = /\nname = "([^"]+)"/.exec(block)?.[1];
    const version = /\nversion = "([^"]+)"/.exec(block)?.[1];
    if (name && version && !out.has(`cargo:${name}`)) out.set(`cargo:${name}`, version);
  }
  return out;
}

export type CryptoInventoryRow = Readonly<{
  readonly primitive: string;
  readonly library: string;
  readonly version: string;
  readonly usages: readonly Readonly<{ readonly file: string; readonly function: string }>[];
  readonly knownAnswerTests: readonly string[];
}>;

/** Cryptography inventory generated from the code: primitive, library and exact locked version, users, tests. */
export function buildCryptoInventory(repoRoot: string): readonly CryptoInventoryRow[] {
  const versions = lockVersions(repoRoot);
  const nodeVersion = 'runtime (node:crypto, Node 22)';
  const rows = new Map<string, { primitive: string; library: string; version: string; usages: Map<string, string> }>();
  const add = (primitive: string, library: string, version: string, file: string, fn: string) => {
    const key = `${primitive}|${library}`;
    const row = rows.get(key) ?? { primitive, library, version, usages: new Map<string, string>() };
    row.usages.set(`${file}#${fn}`, fn);
    rows.set(key, row);
  };
  for (const dir of CRYPTO_SCAN_DIRS) {
    for (const abs of walkFiles(join(repoRoot, dir), /\.(ts|js|mjs)$/)) {
      if (/\.test\.(ts|js|mjs)$/.test(abs)) continue;
      const rel = relative(repoRoot, abs).replaceAll('\\', '/');
      const lines = readFileSync(abs, 'utf8').split('\n');
      lines.forEach((line, i) => {
        for (const p of CRYPTO_PATTERNS) {
          if (p.pattern.test(line)) {
            const version = p.library.startsWith('@') ? (versions.get(p.library) ?? 'unlocked') : p.library === 'node:crypto' ? nodeVersion : 'in-repo';
            add(p.primitive, p.library, version, rel, enclosingFunction(lines, i));
          }
        }
      });
    }
  }
  for (const dir of RUST_SCAN_DIRS) {
    for (const abs of walkFiles(join(repoRoot, dir), /\.rs$/)) {
      const rel = relative(repoRoot, abs).replaceAll('\\', '/');
      const lines = readFileSync(abs, 'utf8').split('\n');
      lines.forEach((line, i) => {
        for (const p of RUST_CRYPTO_PATTERNS) {
          if (p.pattern.test(line)) add(p.primitive, `crate ${p.crate}`, versions.get(`cargo:${p.crate}`) ?? 'unlocked', rel, enclosingFunction(lines, i));
        }
      });
    }
  }
  // Known-answer and vector tests: test files that mention known answers, vectors or KATs and the primitive's library or module.
  const testFiles = [...walkFiles(join(repoRoot, 'packages/security/src'), /\.test\.ts$/), ...walkFiles(join(repoRoot, 'packages/civic-integrity/tests'), /\.test\.ts$/), ...walkFiles(join(repoRoot, 'tests'), /^skyrey-.*\.test\.ts$/)];
  const testTexts = testFiles.map((abs) => ({ rel: relative(repoRoot, abs).replaceAll('\\', '/'), text: readFileSync(abs, 'utf8') }));
  return Object.freeze(
    [...rows.values()]
      .map((row) => {
        const users = [...row.usages.keys()].map((k) => k.split('#')[0]!);
        const modules = new Set(users.map((u) => u.split('/').pop()!.replace(/\.(ts|js|mjs|rs)$/, '')));
        const kats = testTexts
          .filter((t) => /known.answer|known-answer|\bKAT\b|vector/i.test(t.text) && [...modules].some((m) => m.length > 3 && t.text.includes(m)))
          .map((t) => t.rel)
          .sort();
        return Object.freeze({
          primitive: row.primitive,
          library: row.library,
          version: row.version,
          usages: Object.freeze(
            [...row.usages.entries()]
              .map(([k, fn]) => Object.freeze({ file: k.split('#')[0]!, function: fn }))
              .sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.function < b.function ? -1 : a.function > b.function ? 1 : 0)),
          ),
          knownAnswerTests: Object.freeze(kats),
        });
      })
      .sort((a, b) => (a.primitive < b.primitive ? -1 : a.primitive > b.primitive ? 1 : a.library < b.library ? -1 : 1)),
  );
}

export type ExternalAuditPackage = Readonly<{
  readonly schema: typeof AUDIT_PACKAGE_SCHEMA;
  readonly packageId: string;
  readonly purpose: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
  readonly scope: typeof AUDIT_SCOPE;
  readonly artifacts: readonly Readonly<{ readonly path: string; readonly sha256: string }>[];
  readonly cryptoInventoryDigest: string;
  readonly sbomDigest: string;
  readonly findingsDigest: string;
  readonly openCriticalHighCount: number;
  readonly rerunCommands: typeof AUDIT_RERUN_COMMANDS;
  readonly limitations: readonly string[];
  readonly digest: string;
}>;

export type BuiltAuditPackage = Readonly<{
  readonly manifest: ExternalAuditPackage;
  readonly cryptoInventory: readonly CryptoInventoryRow[];
  readonly sbom: unknown;
}>;

/** Builds the package in memory. `buildSbom` is scripts/sunrey-testnet-sbom.mjs#buildCivicCycloneDxSbom. */
export function buildExternalAuditPackage(repoRoot: string, buildSbom: (root: string) => unknown): BuiltAuditPackage {
  const tracker = loadSkyreyFindings(repoRoot);
  const problems = checkSkyreyFindings(repoRoot, tracker);
  if (problems.length > 0) {
    throw new Error(`findings tracker fails its checks:\n${problems.join('\n')}`);
  }
  const artifacts = AUDIT_ARTIFACT_PATHS.map((path) => {
    const abs = join(repoRoot, path);
    if (!existsSync(abs)) throw new Error(`audit package artifact missing: ${path}`);
    return Object.freeze({ path, sha256: sha256File(abs) });
  });
  const cryptoInventory = buildCryptoInventory(repoRoot);
  const sbom = buildSbom(repoRoot);
  const body = {
    schema: AUDIT_PACKAGE_SCHEMA,
    packageId: 'skyrey-cip-waves-0-11',
    purpose: 'Starting material for an independent cryptography audit and penetration test. Not an audit report.',
    legalReviewState: 'RESEARCH_REQUIRED' as const,
    scope: AUDIT_SCOPE,
    artifacts,
    cryptoInventoryDigest: reportBodyDigest({ rows: cryptoInventory } as unknown as Record<string, unknown>),
    sbomDigest: reportBodyDigest(sbom as Record<string, unknown>),
    findingsDigest: skyreyFindingsDigest(tracker),
    openCriticalHighCount: openCriticalHighFindings(tracker).length,
    rerunCommands: AUDIT_RERUN_COMMANDS,
    limitations: Object.freeze([
      'No independent auditor has reviewed this code; nothing here is audited or certified.',
      'Fuzz results read "no failure found in N cases with seed S"; formal results are model checked within stated bounds.',
      'The cryptography inventory is generated by pattern search; an auditor should confirm it against the code.',
      'The Cargo closure includes development dependencies (Cargo.lock does not separate them).',
      'Nothing here changes a LIVE_* flag, ENVIRONMENT, a capability status or the testimony vault switch.',
    ]),
  };
  return Object.freeze({
    manifest: Object.freeze({ ...body, digest: reportBodyDigest(body as unknown as Record<string, unknown>) }),
    cryptoInventory,
    sbom,
  });
}

/** Writes manifest.json, crypto-inventory.json and sbom.cdx.json into docs/assurance/skyrey-audit-package/. */
export function writeExternalAuditPackage(repoRoot: string, built: BuiltAuditPackage): readonly string[] {
  const dir = join(repoRoot, AUDIT_PACKAGE_DIR_REL);
  mkdirSync(dir, { recursive: true });
  const files: [string, unknown][] = [
    ['manifest.json', built.manifest],
    ['crypto-inventory.json', { schema: 'sunrey.skyrey.crypto_inventory.v1', rows: built.cryptoInventory }],
    ['sbom.cdx.json', built.sbom],
  ];
  for (const [name, value] of files) {
    writeFileSync(join(dir, name), `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  }
  return Object.freeze(files.map(([name]) => `${AUDIT_PACKAGE_DIR_REL}/${name}`));
}
