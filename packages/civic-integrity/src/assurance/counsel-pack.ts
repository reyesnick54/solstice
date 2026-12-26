/**
 * Wave 11 (P11.8) — reproducible counsel evidence packs (factual only).
 *
 * Pattern inspiration (not imported): packages/platform/src/helios/regulatory-evidence/report-generator.ts
 * — structured sections, content hash, no platform dependency in civic code.
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { commitCanonical } from '@solstice/sunrey-chain';

import {
  assertCounselPackConclusionFree,
  assertCounselPackNoTestimonyProhibitedFields,
} from './counsel-safety.ts';
import {
  COUNSEL_PACK_TOPIC_IDS,
  findCounselPackTopic,
  type CounselPackTopic,
} from './counsel-topics.ts';

export const COUNSEL_PACK_HEADER =
  'Prepared for counsel review. Not legal advice. Contains no legal conclusions.' as const;

export const COUNSEL_PACK_FOOTER = COUNSEL_PACK_HEADER;

export const COUNSEL_PACK_MANIFEST_SCHEMA_ID = 'cip.counsel_pack_manifest.v1' as const;

/** The one SkyRey threat register (P11.1), checked by scripts/check-skyrey-threat-coverage.mjs. */
export const SKYREY_THREAT_REGISTER_REL = 'docs/architecture/threat-models/skyrey-threat-register.json' as const;
/** The latest go/no-go report (P11.6), written by `npm run skyrey:go-no-go`. */
export const SKYREY_GO_NO_GO_REL = 'docs/assurance/skyrey-go-no-go-latest.json' as const;

function sha256HexBuffer(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

function sha256HexUtf8(text: string): string {
  return sha256HexBuffer(Buffer.from(text, 'utf8'));
}

function sortKeysDeep(value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString();
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  const obj = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(obj).sort()) {
    out[key] = sortKeysDeep(obj[key]);
  }
  return out;
}

function counselCanonicalJson(value: unknown): string {
  return JSON.stringify(sortKeysDeep(value));
}

function readRepoText(repoRoot: string, relPath: string): string {
  const abs = join(repoRoot, relPath);
  if (!existsSync(abs)) {
    throw new Error(`counsel pack missing file reference: ${relPath}`);
  }
  return readFileSync(abs, 'utf8');
}

function digestRepoFile(repoRoot: string, relPath: string): string {
  const abs = join(repoRoot, relPath);
  return sha256HexBuffer(readFileSync(abs));
}

export function computeCounselPackTestRunDigest(repoRoot: string, testFiles: readonly string[]): string {
  const rows = [...new Set(testFiles)]
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .map((rel) => ({
      testFile: rel,
      contentDigest: digestRepoFile(repoRoot, rel),
    }));
  return sha256HexUtf8(commitCanonical({ testRun: rows }));
}

export type SkyreyAssuranceRegister = Readonly<{
  readonly schemaId: string;
  readonly digest: string;
  readonly raw: unknown;
}>;

export function loadSkyreyThreatRegister(repoRoot: string): SkyreyAssuranceRegister {
  const rawText = readRepoText(repoRoot, SKYREY_THREAT_REGISTER_REL);
  const raw = JSON.parse(rawText) as unknown;
  return Object.freeze({
    schemaId: SKYREY_THREAT_REGISTER_REL,
    digest: sha256HexUtf8(rawText.trimEnd()),
    raw,
  });
}

/**
 * Pins the go/no-go report by its `reportDigest`, which excludes `runMetadata` (wall-clock time),
 * so regenerating the report with the same inputs leaves every counsel pack byte-identical.
 */
export function loadSkyreyGoNoGoReport(repoRoot: string): SkyreyAssuranceRegister {
  const rawText = readRepoText(repoRoot, SKYREY_GO_NO_GO_REL);
  const raw = JSON.parse(rawText) as { reportDigest?: unknown };
  if (typeof raw.reportDigest !== 'string' || !/^[0-9a-f]{64}$/.test(raw.reportDigest)) {
    throw new Error(`${SKYREY_GO_NO_GO_REL}: reportDigest missing`);
  }
  return Object.freeze({ schemaId: SKYREY_GO_NO_GO_REL, digest: raw.reportDigest, raw });
}

type ThreatRow = { threatId: string; layer: string; status: string; adversary: string; reason?: string; residualRisk?: string };
type GoNoGoMetricRow = { metricId: string; status: string; provenance: string; countsForGo: boolean; observed: string; target: string };

function threatOpenItems(register: SkyreyAssuranceRegister): readonly string[] {
  const rows = ((register.raw as { threats?: ThreatRow[] }).threats ?? []).filter((row) => row.status !== 'COVERED');
  return rows.map((row) => `${row.threatId} (${row.layer}, ${row.status}): ${row.adversary} — ${row.reason ?? row.residualRisk ?? 'see register'}`);
}

function goNoGoOpenItems(report: SkyreyAssuranceRegister): readonly string[] {
  const raw = report.raw as { decision?: string; metrics?: GoNoGoMetricRow[] };
  const items = (raw.metrics ?? [])
    .filter((m) => m.status !== 'MET' || !m.countsForGo)
    .map((m) => `${m.metricId}: ${m.status} (observed ${m.observed}, target ${m.target}, ${m.provenance}${m.countsForGo ? '' : ', does not count for GO'})`);
  return [`decision: ${raw.decision ?? 'unknown'}`, ...items];
}

function formatFileRef(repoRoot: string, path: string, line: number, note: string): string {
  const exists = existsSync(join(repoRoot, path));
  if (!exists) {
    throw new Error(`counsel pack unresolved reference: ${path}`);
  }
  return `- \`${path}:${line}\` — ${note}`;
}

function renderTopicMarkdown(
  topic: CounselPackTopic,
  input: {
    readonly repoRoot: string;
    readonly threatRegister: SkyreyAssuranceRegister;
    readonly goNoGo: SkyreyAssuranceRegister;
    readonly testRunDigest: string;
  },
): string {
  const lines: string[] = [];
  lines.push(COUNSEL_PACK_HEADER);
  lines.push('');
  lines.push(`# ${topic.title}`);
  lines.push('');
  lines.push(`Topic id: \`${topic.topicId}\``);
  lines.push(`ADR references: ${topic.adrRefs.map((a) => `\`${a}\``).join(', ')}`);
  if (topic.capabilityIds.length > 0) {
    lines.push(`Live capabilities: ${topic.capabilityIds.map((c) => `\`${c}\``).join(', ')}`);
  }
  lines.push('');
  lines.push('## Questions for counsel');
  lines.push('');
  topic.questionsForCounsel.forEach((q, index) => {
    lines.push(`${index + 1}. ${q}`);
  });
  lines.push('');
  lines.push('## Facts (engineering description only)');
  lines.push('');
  for (const fact of topic.facts) {
    lines.push(`### ${fact.factId}`);
    lines.push('');
    lines.push(fact.statement);
    lines.push('');
    lines.push('Sources:');
    for (const ref of fact.refs) {
      lines.push(formatFileRef(input.repoRoot, ref.path, ref.line, ref.note));
    }
    lines.push('');
  }
  lines.push('## Controls and tests');
  lines.push('');
  for (const control of topic.controls) {
    lines.push(`### ${control.controlId}`);
    lines.push('');
    lines.push(control.description);
    lines.push('');
    lines.push(formatFileRef(input.repoRoot, control.codeRef.path, control.codeRef.line, control.codeRef.note));
    if (control.testFiles.length > 0) {
      lines.push('');
      lines.push('Automated tests:');
      for (const testFile of control.testFiles) {
        lines.push(`- \`${testFile}\``);
      }
    }
    lines.push('');
  }
  lines.push(`Test-run digest (listed tests, content hashes): \`${input.testRunDigest}\``);
  lines.push('');
  lines.push('## Parameters (legal review state)');
  lines.push('');
  for (const param of topic.parameters) {
    lines.push(`- **${param.parameterId}** (\`${param.legalReviewState}\`): ${param.description}`);
    lines.push(formatFileRef(input.repoRoot, param.codeRef.path, param.codeRef.line, param.codeRef.note));
  }
  lines.push('');
  lines.push('## Known limits and open items');
  lines.push('');
  lines.push(`Threat register: \`${SKYREY_THREAT_REGISTER_REL}\` (content digest \`${input.threatRegister.digest}\`)`);
  const threatItems = threatOpenItems(input.threatRegister);
  lines.push('');
  if (threatItems.length === 0) {
    lines.push('- Every registered threat is COVERED by a control and a test.');
  } else {
    for (const item of threatItems) lines.push(`- ${item}`);
  }
  lines.push('');
  lines.push(`Go / no-go report: \`${SKYREY_GO_NO_GO_REL}\` (report digest \`${input.goNoGo.digest}\`)`);
  lines.push('');
  for (const item of goNoGoOpenItems(input.goNoGo)) lines.push(`- ${item}`);
  lines.push('');
  lines.push(COUNSEL_PACK_FOOTER);
  return lines.join('\n');
}

export type CounselPackManifestFile = Readonly<{
  readonly path: string;
  readonly digest: string;
}>;

export type CounselPackManifest = Readonly<{
  readonly schemaId: typeof COUNSEL_PACK_MANIFEST_SCHEMA_ID;
  readonly topicId: string;
  readonly packDigest: string;
  readonly files: readonly CounselPackManifestFile[];
  readonly threatRegisterDigest: string;
  readonly goNoGoReportDigest: string;
  readonly testRunDigest: string;
  readonly runMetadata: Readonly<{
    readonly generator: 'skyrey:counsel-pack';
    readonly outputTopicDir: string;
  }>;
}>;

export type GeneratedCounselPack = Readonly<{
  readonly topicId: string;
  readonly outputDir: string;
  readonly packMarkdown: string;
  readonly manifest: CounselPackManifest;
}>;

function collectTestFiles(topic: CounselPackTopic): string[] {
  const files = new Set<string>();
  for (const control of topic.controls) {
    for (const testFile of control.testFiles) {
      files.add(testFile);
    }
  }
  return [...files];
}

export function generateCounselPack(input: {
  readonly repoRoot: string;
  readonly topicId: string;
  readonly outputDir?: string;
}): GeneratedCounselPack {
  const topic = findCounselPackTopic(input.topicId);
  if (!topic) {
    throw new Error(`unknown counsel pack topic: ${input.topicId}`);
  }
  const threatRegister = loadSkyreyThreatRegister(input.repoRoot);
  const goNoGo = loadSkyreyGoNoGoReport(input.repoRoot);
  const testFiles = collectTestFiles(topic);
  const testRunDigest = computeCounselPackTestRunDigest(input.repoRoot, testFiles);
  const packMarkdown = renderTopicMarkdown(topic, {
    repoRoot: input.repoRoot,
    threatRegister,
    goNoGo,
    testRunDigest,
  });
  assertCounselPackConclusionFree(packMarkdown);

  const outputDir =
    input.outputDir ?? join(input.repoRoot, 'docs/assurance/counsel-packs', topic.topicId);
  mkdirSync(outputDir, { recursive: true });

  const packPath = 'pack.md';
  const manifestPath = 'manifest.json';
  const packDigest = sha256HexUtf8(packMarkdown);

  writeFileSync(join(outputDir, packPath), packMarkdown, 'utf8');

  const runMetadata = Object.freeze({
    generator: 'skyrey:counsel-pack' as const,
    outputTopicDir: `docs/assurance/counsel-packs/${topic.topicId}`,
  });

  const manifestObject = {
    schemaId: COUNSEL_PACK_MANIFEST_SCHEMA_ID,
    topicId: topic.topicId,
    packDigest,
    threatRegisterDigest: threatRegister.digest,
    goNoGoReportDigest: goNoGo.digest,
    testRunDigest,
    files: [{ path: packPath, digest: packDigest }],
    runMetadata,
  };
  const manifestJson = `${counselCanonicalJson(manifestObject)}\n`;
  writeFileSync(join(outputDir, manifestPath), manifestJson, 'utf8');
  const manifestFileDigest = sha256HexUtf8(manifestJson);

  assertCounselPackNoTestimonyProhibitedFields(manifestObject);

  const allFiles: readonly CounselPackManifestFile[] = Object.freeze([
    Object.freeze({ path: packPath, digest: packDigest }),
    Object.freeze({ path: manifestPath, digest: manifestFileDigest }),
  ]);

  const fullManifest: CounselPackManifest = Object.freeze({
    schemaId: COUNSEL_PACK_MANIFEST_SCHEMA_ID,
    topicId: topic.topicId,
    packDigest,
    files: allFiles,
    threatRegisterDigest: threatRegister.digest,
    goNoGoReportDigest: goNoGo.digest,
    testRunDigest,
    runMetadata,
  });

  return Object.freeze({
    topicId: topic.topicId,
    outputDir,
    packMarkdown,
    manifest: fullManifest,
  });
}

export function runSecretScanOnCounselPackOutput(repoRoot: string, outputDir: string): void {
  const result = spawnSync('python3', ['scripts/secret-scan.py', '--root', outputDir], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error(`secret scan failed on counsel pack output: ${result.stderr ?? result.stdout}`);
  }
}

export function assertCounselPackFileReferencesResolve(repoRoot: string, topicId: string): void {
  const topic = findCounselPackTopic(topicId);
  if (!topic) throw new Error(`unknown topic ${topicId}`);
  for (const fact of topic.facts) {
    for (const ref of fact.refs) {
      readRepoText(repoRoot, ref.path);
    }
  }
  for (const control of topic.controls) {
    readRepoText(repoRoot, control.codeRef.path);
    for (const testFile of control.testFiles) {
      readRepoText(repoRoot, testFile);
    }
  }
  for (const param of topic.parameters) {
    readRepoText(repoRoot, param.codeRef.path);
    if (param.legalReviewState !== 'RESEARCH_REQUIRED') {
      throw new Error(`parameter ${param.parameterId} must be RESEARCH_REQUIRED`);
    }
  }
}

export function listCounselPackTopicIds(): readonly string[] {
  return COUNSEL_PACK_TOPIC_IDS;
}

export { COUNSEL_PACK_TOPIC_IDS, findCounselPackTopic } from './counsel-topics.ts';
export {
  assertCounselPackConclusionFree,
  assertCounselPackNoTestimonyProhibitedFields,
  scanCounselPackConclusionPhrases,
  COUNSEL_PACK_FORBIDDEN_PHRASES,
  COUNSEL_PACK_PROHIBITED_JSON_KEYS,
} from './counsel-safety.ts';