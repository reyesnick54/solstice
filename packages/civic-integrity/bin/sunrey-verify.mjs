#!/usr/bin/env node
/**
 * sunrey-verify — offline checks of public CIP data. No network access: every input is a local file
 * (a saved API response, an export, an epoch export). Exit code 0 = verified, 1 = failed, 2 = usage.
 *
 *   sunrey-verify envelope <response.json>
 *   sunrey-verify inclusion <evidence-batch-response.json> [--anchored-roots roots.txt]
 *   sunrey-verify asof <export.ndjson> [--snapshot-digest <hex>]
 *   sunrey-verify gate <epoch-export.json> <anchored-root-hex>
 *   sunrey-verify emission <emission.json>
 *
 * Run with: node --experimental-strip-types bin/sunrey-verify.mjs …
 */
import { readFileSync } from 'node:fs';

const verifiers = await import('../src/verifiers/index.ts');

function usage() {
  process.stderr.write('usage: sunrey-verify <envelope|inclusion|asof|gate|emission> <file> [options]\n');
  process.exit(2);
}

function option(args, name) {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
}

function bigintify(value) {
  if (typeof value === 'string' && /^-?\d+$/.test(value)) return BigInt(value);
  return value;
}

const [command, file, ...rest] = process.argv.slice(2);
if (!command || !file) usage();
const text = readFileSync(file, 'utf8');
let outcome;
switch (command) {
  case 'envelope':
    outcome = verifiers.verifyEnvelope(JSON.parse(text));
    break;
  case 'inclusion': {
    const body = JSON.parse(text);
    const data = body.data ?? body;
    if (!data.inclusionProof) {
      outcome = { ok: false, reason: 'response has no inclusionProof (request it with ?leaf=)' };
      break;
    }
    const rootsFile = option(rest, '--anchored-roots');
    const roots = rootsFile
      ? new Set(readFileSync(rootsFile, 'utf8').split(/\s+/).filter(Boolean))
      : undefined;
    outcome = verifiers.verifyInclusion(
      { ...data.inclusionProof, leafCount: data.leafCount ?? data.leaves?.length ?? 0 },
      data.batchRoot,
      roots,
    );
    break;
  }
  case 'asof':
    outcome = verifiers.rebuildAsOf(text, option(rest, '--snapshot-digest'));
    break;
  case 'gate': {
    if (!rest[0]) usage();
    outcome = verifiers.replayGate(JSON.parse(text), rest[0]);
    break;
  }
  case 'emission': {
    const raw = JSON.parse(text);
    outcome = verifiers.verifyEmission({
      epoch: BigInt(raw.epoch),
      parameterSetVersion: raw.parameterSetVersion,
      totalQuantity: BigInt(raw.totalQuantity),
      contributions: raw.contributions.map((row) => ({ epochPseudonym: row.epochPseudonym, deltaRMinor: bigintify(String(row.deltaRMinor)) })),
      split: raw.split?.map((row) => ({ epochPseudonym: row.epochPseudonym, quantity: bigintify(String(row.quantity)) })),
    });
    break;
  }
  default:
    usage();
}
process.stdout.write(`${outcome.ok ? 'VERIFIED' : 'FAILED'}: ${outcome.reason}\n`);
for (const [key, value] of Object.entries(outcome)) {
  if (key !== 'ok' && key !== 'reason') process.stdout.write(`  ${key}: ${value}\n`);
}
process.exit(outcome.ok ? 0 : 1);
