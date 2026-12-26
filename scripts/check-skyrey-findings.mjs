#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  assertActivationTransition,
  parseSkyreyFindingsDocument,
  validateSkyreyFindingsDocument,
} from '../packages/civic-integrity/src/assurance/findings-check.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const findingsPath = process.argv[2] ?? join(ROOT, 'docs/assurance/skyrey-findings.json');

const raw = JSON.parse(readFileSync(findingsPath, 'utf8'));
const parsed = parseSkyreyFindingsDocument(raw);
if (!parsed.document) {
  console.error(`check-skyrey-findings: ${findingsPath} failed validation`);
  for (const issue of parsed.issues) {
    console.error(`  ${issue.path}: [${issue.code}] ${issue.message}`);
  }
  process.exit(1);
}

const issues = validateSkyreyFindingsDocument(parsed.document);
if (issues.length > 0) {
  console.error(`check-skyrey-findings: document rules failed for ${findingsPath}`);
  for (const issue of issues) {
    console.error(`  ${issue.path}: [${issue.code}] ${issue.message}`);
  }
  process.exit(1);
}

try {
  assertActivationTransition(parsed.document);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

console.log(`check-skyrey-findings: OK (${parsed.document.findings.length} findings, ${parsed.document.activationState})`);
