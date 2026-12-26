#!/usr/bin/env node
/**
 * Validate SkyRey threat register: controls, tests, layer coverage, invariant touch, doc sync.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseJsonStrict } from './check-json-integrity.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const THREAT_REGISTER_REL = 'docs/architecture/threat-models/skyrey-threat-register.json';
const CIP_THREAT_MODEL_REL = 'docs/architecture/threat-models/SKYREY_CIP_THREAT_MODEL.md';
const TESTIMONY_THREAT_MODEL_REL = 'docs/architecture/threat-models/SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md';

const LAYERS = ['L0', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8'];
const INVARIANTS = ['I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7'];
const TESTIMONY_ADVERSARIES = Array.from({ length: 10 }, (_, i) => `T${i + 1}`);

const TEST_TITLE_RE = /(?:\bit|\btest|\bdescribe)\s*\(\s*(['"`])([^'"`]+)\1/g;

function exportSymbolPresent(source, symbol) {
  const patterns = [
    new RegExp(`export\\s+(?:async\\s+)?function\\s+${symbol}\\b`),
    new RegExp(`export\\s+const\\s+${symbol}\\b`),
    new RegExp(`export\\s+class\\s+${symbol}\\b`),
    new RegExp(`export\\s+type\\s+${symbol}\\b`),
    new RegExp(`export\\s*\\{[^}]*\\b${symbol}\\b`),
  ];
  return patterns.some((re) => re.test(source));
}

function collectTestTitles(filePath, root = ROOT) {
  const abs = join(root, filePath);
  if (!existsSync(abs)) {
    return null;
  }
  const text = readFileSync(abs, 'utf8');
  const titles = new Set();
  let match;
  TEST_TITLE_RE.lastIndex = 0;
  while ((match = TEST_TITLE_RE.exec(text)) !== null) {
    titles.add(match[2]);
  }
  return titles;
}

function extractIdsFromMarkdown(rel, kind, root = ROOT) {
  const text = readFileSync(join(root, rel), 'utf8');
  if (kind === 'cip') {
    return [...text.matchAll(/\b(SKY-L\d+-\d{3})\b/g)].map((m) => m[1]);
  }
  return [...text.matchAll(/\*\*(T\d+)\*\*/g)].map((m) => m[1]);
}

function validateThreatRegisterShape(doc, rel = THREAT_REGISTER_REL) {
  if (!doc || typeof doc !== 'object' || doc.schema !== 'sunrey.skyrey.threat_register.v1') {
    throw new Error(`${rel}: schema must be sunrey.skyrey.threat_register.v1`);
  }
  if (!Array.isArray(doc.threats)) {
    throw new Error(`${rel}: threats[] required`);
  }
  return doc;
}

export function loadThreatRegister(root = ROOT) {
  const rel = THREAT_REGISTER_REL;
  const abs = join(root, rel);
  if (!existsSync(abs)) {
    throw new Error(`${rel}: missing threat register`);
  }
  return validateThreatRegisterShape(parseJsonStrict(readFileSync(abs, 'utf8'), rel), rel);
}

/**
 * @param {string} [root]
 * @param {{ register?: unknown }} [options] Pass `register` to check an in-memory register against
 *   the files under `root` (used by tests so they never copy the repository).
 */
export function checkSkyreyThreatCoverage(root = ROOT, options = {}) {
  const findings = [];
  const partial = [];
  const accepted = [];
  let register;
  try {
    register = options.register === undefined ? loadThreatRegister(root) : validateThreatRegisterShape(options.register);
  } catch (error) {
    return {
      findings: [error instanceof Error ? error.message : String(error)],
      partial,
      accepted,
    };
  }

  const threats = register.threats;
  const registerIds = new Set();
  const layerCounts = Object.fromEntries(LAYERS.map((l) => [l, 0]));
  const invariantCovered = Object.fromEntries(INVARIANTS.map((i) => [i, false]));

  for (const row of threats) {
    if (!row || typeof row !== 'object') {
      findings.push('threat register: malformed row');
      continue;
    }
    const { threatId, layer, status, reason, controls, tests, invariantsTouched } = row;
    if (typeof threatId !== 'string' || threatId.length === 0) {
      findings.push('threat register: row missing threatId');
      continue;
    }
    if (registerIds.has(threatId)) {
      findings.push(`threat register: duplicate threatId ${threatId}`);
    }
    registerIds.add(threatId);
    if (!LAYERS.includes(layer)) {
      findings.push(`${threatId}: invalid layer ${String(layer)}`);
    } else {
      layerCounts[layer] += 1;
    }
    if (!['COVERED', 'PARTIAL', 'ACCEPTED_RISK'].includes(status)) {
      findings.push(`${threatId}: invalid status ${String(status)}`);
    }
    if ((status === 'PARTIAL' || status === 'ACCEPTED_RISK') && (typeof reason !== 'string' || reason.length < 8)) {
      findings.push(`${threatId}: PARTIAL/ACCEPTED_RISK requires reason (≥8 chars)`);
    }
    if (status === 'PARTIAL') partial.push({ threatId, reason: reason ?? '' });
    if (status === 'ACCEPTED_RISK') accepted.push({ threatId, reason: reason ?? '' });

    if (status === 'COVERED' && Array.isArray(invariantsTouched)) {
      for (const inv of invariantsTouched) {
        if (INVARIANTS.includes(inv)) invariantCovered[inv] = true;
      }
    }

    if (!Array.isArray(controls) || controls.length === 0) {
      findings.push(`${threatId}: controls[] required`);
    } else {
      for (const ctl of controls) {
        if (!ctl?.file || !ctl?.symbol) {
          findings.push(`${threatId}: control missing file or symbol`);
          continue;
        }
        const ctlPath = join(root, ctl.file);
        if (!existsSync(ctlPath)) {
          findings.push(`${threatId}: control file missing ${ctl.file}`);
          continue;
        }
        const src = readFileSync(ctlPath, 'utf8');
        if (!exportSymbolPresent(src, ctl.symbol)) {
          findings.push(`${threatId}: control ${ctl.file} does not export ${ctl.symbol}`);
        }
      }
    }

    if (!Array.isArray(tests) || tests.length === 0) {
      findings.push(`${threatId}: tests[] required`);
    } else {
      for (const test of tests) {
        if (!test?.file || !test?.name) {
          findings.push(`${threatId}: test missing file or name`);
          continue;
        }
        const titles = collectTestTitles(test.file, root);
        if (titles === null) {
          findings.push(`${threatId}: test file missing ${test.file}`);
        } else if (!titles.has(test.name)) {
          findings.push(`${threatId}: test file ${test.file} has no title exactly matching ${JSON.stringify(test.name)}`);
        }
      }
    }
  }

  for (const layer of LAYERS) {
    if (layerCounts[layer] < 4) {
      findings.push(`layer ${layer}: needs at least 4 threats (found ${layerCounts[layer]})`);
    }
  }

  for (const inv of INVARIANTS) {
    if (!invariantCovered[inv]) {
      findings.push(`invariant ${inv}: no COVERED threat lists it in invariantsTouched`);
    }
  }

  for (const t of TESTIMONY_ADVERSARIES) {
    if (!registerIds.has(t)) {
      findings.push(`testimony adversary ${t} missing from register`);
    }
  }

  const cipMd = join(root, CIP_THREAT_MODEL_REL);
  const testimonyMd = join(root, TESTIMONY_THREAT_MODEL_REL);
  if (!existsSync(cipMd)) {
    findings.push(`${CIP_THREAT_MODEL_REL}: missing`);
  }
  if (!existsSync(testimonyMd)) {
    findings.push(`${TESTIMONY_THREAT_MODEL_REL}: missing`);
  }

  if (existsSync(cipMd) && existsSync(testimonyMd)) {
    const cipIds = new Set(extractIdsFromMarkdown(CIP_THREAT_MODEL_REL, 'cip', root));
    const testimonyIds = new Set(extractIdsFromMarkdown(TESTIMONY_THREAT_MODEL_REL, 'testimony', root));
    for (const id of cipIds) {
      if (!registerIds.has(id)) findings.push(`SKYREY_CIP_THREAT_MODEL.md lists ${id} not in register`);
    }
    for (const id of testimonyIds) {
      if (!registerIds.has(id)) findings.push(`SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md lists ${id} not in register`);
    }
    for (const id of registerIds) {
      if (id.startsWith('SKY-') && !cipIds.has(id)) {
        findings.push(`register threatId ${id} not listed in SKYREY_CIP_THREAT_MODEL.md`);
      }
      if (/^T\d+$/.test(id) && !testimonyIds.has(id)) {
        findings.push(`register threatId ${id} not listed in SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md`);
      }
    }
  }

  return { findings, partial, accepted };
}

function main() {
  const { findings, partial, accepted } = checkSkyreyThreatCoverage(ROOT);
  if (partial.length > 0) {
    console.log('[ARCHITECTURE] skyrey-threats PARTIAL:');
    for (const row of partial) {
      console.log(`  ${row.threatId}: ${row.reason}`);
    }
  }
  if (accepted.length > 0) {
    console.log('[ARCHITECTURE] skyrey-threats ACCEPTED_RISK:');
    for (const row of accepted) {
      console.log(`  ${row.threatId}: ${row.reason}`);
    }
  }
  if (findings.length > 0) {
    console.error('[ARCHITECTURE] skyrey-threat-coverage failed:');
    for (const finding of findings) {
      console.error(`  ${finding}`);
    }
    process.exit(1);
  }
  console.log('[ARCHITECTURE] skyrey-threat-coverage: ok');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}