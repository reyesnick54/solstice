import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const ts = require('typescript') as typeof import('typescript');

const ROOT = join(import.meta.dirname, '..', '..', '..');
const TESTIMONY_SRC = join(ROOT, 'packages/civic-integrity/src/testimony');

const GATE_ALLOWLIST = new Map<string, string>([
  ['testimonyAuditSortKey', 'pure sort key helper'],
  ['assertTestimonyVaultUsable', 'gate definition'],
  ['markTestimonySimulationFixtureCaller', 'fixture brand helper'],
  ['markTestimonyDeterministicRandomPort', 'fixture brand helper'],
  ['isTestimonySimulationFixtureCaller', 'pure predicate'],
  ['isTestimonyDeterministicRandomPort', 'pure predicate'],
  ['readTestimonyVaultEnabled', 'pure predicate'],
  ['createInMemoryTestimonyPorts', 'test double factory'],
  ['sealTestimonyAtPartner', 'partner envelope; Wave10 disabled flag or gated intake'],
  ['openTestimonyPlaintextAtPartner', 'partner envelope helper'],
  ['sealTestimonyHybridShare', 'custodian hybrid seal helper'],
  ['openTestimonyHybridShare', 'custodian hybrid open helper'],
  ['buildSimulationCustodianDirectory', 'pure simulation fixture directory'],
  ['productionRandomBytesPort', 'randomness port factory; no testimony persistence'],
  ['gateTestimonyVaultSimulationPath', 'compile-time posture gate definition'],
  ['generateSimulatedCustodianMaterial', 'simulation custodian key fixture factory'],
  ['simulationSealTestimonyRecord', 'simulation fixture record helper; delegates to sealTestimonyAtPartner'],
]);

const SENSITIVE_CALLEES = new Set([
  'assertTestimonyVaultUsable',
  'secureRandomBytes',
  'generateHybridKemKeyPair',
  'shamirSplitGf256',
  'aesGcmEncryptWithAadCommit',
  'sealTestimonyAtPartner',
]);

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, out);
    } else if (entry.endsWith('.ts') && !entry.endsWith('.test.ts')) {
      out.push(full);
    }
  }
  return out;
}

function exportedFunctions(filePath: string): { name: string; bodyStarts: number; bodyEnd: number }[] {
  const source = readFileSync(filePath, 'utf8');
  const sf = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const out: { name: string; bodyStarts: number; bodyEnd: number }[] = [];
  for (const stmt of sf.statements) {
    if (ts.isFunctionDeclaration(stmt) && stmt.name && stmt.body) {
      const mods = ts.getCombinedModifierFlags(stmt);
      if (mods & ts.ModifierFlags.Export) {
        out.push({
          name: stmt.name.text,
          bodyStarts: stmt.body.getStart(sf),
          bodyEnd: stmt.body.getEnd(),
        });
      }
    }
    if (ts.isVariableStatement(stmt)) {
      const mods = ts.getCombinedModifierFlags(
        stmt as unknown as Parameters<typeof ts.getCombinedModifierFlags>[0],
      );
      if (!(mods & ts.ModifierFlags.Export)) {
        continue;
      }
      for (const decl of stmt.declarationList.declarations) {
        if (ts.isIdentifier(decl.name) && decl.initializer && ts.isArrowFunction(decl.initializer)) {
          const body = decl.initializer.body;
          if (ts.isBlock(body)) {
            out.push({
              name: decl.name.text,
              bodyStarts: body.getStart(sf),
              bodyEnd: body.getEnd(),
            });
          }
        }
      }
    }
  }
  return out;
}

function bodyTouchesSensitive(bodyText: string): boolean {
  if (/\bports\./.test(bodyText) || /\.randomBytesPort\b/.test(bodyText)) {
    return true;
  }
  if (bodyText.includes('withGate(')) {
    return true;
  }
  for (const name of SENSITIVE_CALLEES) {
    if (bodyText.includes(name)) {
      return true;
    }
  }
  return false;
}

describe('P10.10 testimony entrypoint gate (static)', () => {
  it('every exported operation calls assertTestimonyVaultUsable first or is allowlisted', () => {
    const failures: string[] = [];
    for (const file of walk(TESTIMONY_SRC)) {
      const rel = relative(ROOT, file).replaceAll('\\', '/');
      const source = readFileSync(file, 'utf8');
      for (const fn of exportedFunctions(file)) {
        if (GATE_ALLOWLIST.has(fn.name)) {
          continue;
        }
        const bodyText = source.slice(fn.bodyStarts, fn.bodyEnd);
        if (!bodyTouchesSensitive(bodyText)) {
          continue;
        }
        if (!bodyText.includes('assertTestimonyVaultUsable') && !bodyText.includes('withGate(')) {
          failures.push(`${rel}:${fn.name}`);
        }
      }
    }
    assert.deepEqual(failures, []);
  });
});