/**
 * Wave 11 / P11.2 — civic fuzz smoke, permanent regressions and the TypeScript / browser / Rust
 * differential corpus. The Rust half of the differential check is
 * packages/sunrey-chain/rust/crates/sdk/tests/civic_differential_corpus.rs.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, it } from 'node:test';

import { parseCipJson } from '../packages/civic-integrity/src/api/conventions.ts';
import { CIP_INPUT_LIMITS, CipInputBoundsError } from '../packages/civic-integrity/src/api/input-bounds.ts';
import {
  CIVIC_FUZZ_TARGET_IDS,
  runCivicFuzzProfile,
  runCivicFuzzTarget,
} from '../packages/civic-integrity/src/assurance/fuzz/civic-fuzz.ts';
import {
  buildCivicVerifierDifferentialCorpus,
  CIVIC_DIFFERENTIAL_CORPUS_REL,
  serializeCivicVerifierDifferentialCorpus,
} from '../packages/civic-integrity/src/assurance/fuzz/differential-corpus.ts';
import { decodeIntegrityExportCursor } from '../packages/civic-integrity/src/integrity-read/export.ts';
import { decodeExportCursor, encodeExportCursor } from '../packages/civic-integrity/src/measures/read-models.ts';
import { verifyEnvelope, verifyInclusion } from '../packages/civic-integrity/src/verifiers/index.ts';
import { asUtcInstant } from '../packages/domain/src/index.ts';

const ROOT = join(import.meta.dirname, '..');
const SEED = 1102;

describe('P11.2 SkyRey civic fuzzing', () => {
  it('every civic target runs a FUZZ_SMOKE batch with a fixed seed and reports case counts', async () => {
    const report = await runCivicFuzzProfile('FUZZ_SMOKE', SEED);
    assert.equal(report.targets.length, CIVIC_FUZZ_TARGET_IDS.length);
    for (const row of report.targets) {
      assert.ok(row.cases > 0, row.targetId);
      assert.ok(row.accepted + row.rejected > 0, row.targetId);
    }
    assert.equal(report.claim, `no failure found in ${report.totalCases} cases with seed ${SEED}`);
    // Same seed, same run.
    const again = await runCivicFuzzTarget('civic.verifier.envelope', 'FUZZ_SMOKE', SEED);
    assert.deepEqual(again, report.targets.find((row) => row.targetId === 'civic.verifier.envelope'));
  });

  it('the inventory documents every civic target', () => {
    const doc = readFileSync(join(ROOT, 'docs/assurance/fuzz-targets.md'), 'utf8');
    for (const id of CIVIC_FUZZ_TARGET_IDS) {
      assert.ok(doc.includes(`\`${id}\``), `docs/assurance/fuzz-targets.md is missing ${id}`);
    }
  });

  it('replays every permanent regression case', () => {
    const regressions = JSON.parse(
      readFileSync(join(ROOT, 'tests/assurance/corpus/skyrey/regressions-v1.json'), 'utf8'),
    ) as { cases: { regressionId: string; target: string; input: unknown; expect: string }[] };
    assert.ok(regressions.cases.length >= 4);
    for (const row of regressions.cases) {
      if (row.target === 'civic.json.lone_surrogate') {
        assert.throws(() => parseCipJson(row.input as string), TypeError, row.regressionId);
      } else if (row.target === 'civic.measures.export_cursor') {
        const input = row.input as { asOfUtc: string; lensId: string; domainId: string };
        const cursor = { asOfUtc: asUtcInstant(input.asOfUtc), lensId: input.lensId, domainId: input.domainId };
        assert.deepEqual(decodeExportCursor(encodeExportCursor(cursor)), cursor, row.regressionId);
      } else if (row.target === 'civic.api.export_cursor') {
        assert.throws(() => decodeIntegrityExportCursor(row.input as string), TypeError, row.regressionId);
      } else if (row.target === 'civic.json.bounds') {
        const depth = (row.input as { depth: number }).depth;
        assert.ok(depth > CIP_INPUT_LIMITS.maxJsonDepth);
        assert.throws(() => parseCipJson('['.repeat(depth) + ']'.repeat(depth)), CipInputBoundsError, row.regressionId);
      } else {
        assert.fail(`unknown regression target ${row.target}`);
      }
    }
  });

  it('the checked-in differential corpus is reproducible byte for byte', () => {
    const onDisk = readFileSync(join(ROOT, CIVIC_DIFFERENTIAL_CORPUS_REL), 'utf8');
    assert.equal(serializeCivicVerifierDifferentialCorpus(buildCivicVerifierDifferentialCorpus()), onDisk);
  });

  it('TypeScript and browser verifiers agree on every differential case', async () => {
    const corpus = JSON.parse(readFileSync(join(ROOT, CIVIC_DIFFERENTIAL_CORPUS_REL), 'utf8')) as {
      cases: Record<string, unknown>[];
    };
    const browser = (await import(pathToFileURL(join(ROOT, 'apps/explorer/civic-verify.js')).href)) as {
      verifyEnvelope: (body: unknown) => Promise<{ ok: boolean }>;
      verifyInclusion: (proof: unknown, root: string) => Promise<{ ok: boolean }>;
    };
    let valid = 0;
    for (const row of corpus.cases) {
      let ts: boolean;
      let web: boolean;
      if (row.kind === 'envelope') {
        ts = verifyEnvelope(row.envelope).ok;
        web = (await browser.verifyEnvelope(row.envelope)).ok;
      } else {
        const proof = {
          leafDigest: row.leafDigest as string,
          leafIndex: row.leafIndex as number,
          leafCount: row.leafCount as number,
          siblings: row.siblings as string[],
        };
        ts = verifyInclusion(proof, row.root as string).ok;
        web = (await browser.verifyInclusion(proof, row.root as string)).ok;
      }
      assert.equal(ts, row.valid, `${String(row.caseId)} TypeScript`);
      assert.equal(web, row.valid, `${String(row.caseId)} browser`);
      if (ts) valid += 1;
    }
    assert.ok(valid > 0 && valid < corpus.cases.length);
  });
});
