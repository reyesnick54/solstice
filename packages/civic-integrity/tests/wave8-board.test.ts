import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import {
  buildWave8FixtureBoardLog,
  CIP_POLICY_DOMAIN_CATALOG_VERSION,
  MeasureBoardLog,
  policyDomainCatalogDigest,
  WAVE8_FIXTURE_WEIGHTS_V1,
} from '../src/measures/index.ts';
import { ONE } from '../src/verification/fixed.ts';
import { compareLensSpecs } from '../src/measures/lens/spec.ts';

const PINNED_POLICY_DOMAIN_CATALOG_DIGEST = '0b66d868a3854a3ba679bc3a85a46eac817a0c180ec83e53f00a9fd3eefbee37';

describe('Wave 8 P8.1 — measure board and lens plurality', () => {
  it('policy domain catalog v1 digest is pinned', () => {
    assert.equal(CIP_POLICY_DOMAIN_CATALOG_VERSION, 'cip.policy_domain.catalog.v1');
    const digest = policyDomainCatalogDigest();
    assert.match(digest, /^[0-9a-f]{64}$/u);
    assert.equal(digest, PINNED_POLICY_DOMAIN_CATALOG_DIGEST);
  });

  it('fixture board approves plural lenses in one domain without ranking', () => {
    const log = buildWave8FixtureBoardLog();
    const asOf = asUtcInstant('2026-09-01T00:00:00.000Z');
    const lenses = log.lensesForPolicyDomainAsOf('cip.domain.public_finance.v1', asOf);
    assert.equal(lenses.length, 2);
    const sorted = [...lenses].sort(compareLensSpecs);
    assert.deepEqual(lenses, sorted);
    assert.equal(lenses[0]!.lensId.localeCompare(lenses[1]!.lensId) < 0, true);
  });

  it('evidence weights resolve from the latest APPROVE_EVIDENCE_WEIGHTS at asOf', () => {
    const log = buildWave8FixtureBoardLog();
    const early = log.resolveEvidenceWeights(asUtcInstant('2026-06-15T00:00:00.000Z'));
    assert.ok(early);
    assert.equal(early!.weightsQ32.SOURCE_ATTESTED, WAVE8_FIXTURE_WEIGHTS_V1.SOURCE_ATTESTED);

    const late = log.resolveEvidenceWeights(asUtcInstant('2026-09-01T00:00:00.000Z'));
    assert.ok(late);
    assert.equal(late!.weightsQ32.SOURCE_ATTESTED, (80n * ONE) / 100n);

    const beforeV2 = log.resolveEvidenceWeights(asUtcInstant('2026-07-31T23:59:59.999Z'));
    assert.equal(beforeV2!.weightsQ32.SOURCE_ATTESTED, WAVE8_FIXTURE_WEIGHTS_V1.SOURCE_ATTESTED);
  });

  it('board log is append-only and rejects duplicate decision ids', () => {
    const log = new MeasureBoardLog();
    const t = asUtcInstant('2026-06-01T00:00:00.000Z');
    const base = buildWave8FixtureBoardLog().entries()[0]!;
    log.append({
      decisionId: base.decisionId,
      kind: base.kind,
      payload: base.kind === 'APPROVE_LENS_VERSION' ? base.payload : base.payload,
      effectiveAt: t,
      recordedAt: t,
      approvers: ['a', 'b'],
    });
    assert.throws(() =>
      log.append({
        decisionId: base.decisionId,
        kind: base.kind,
        payload: base.kind === 'APPROVE_LENS_VERSION' ? base.payload : base.payload,
        effectiveAt: t,
        recordedAt: t,
        approvers: ['a', 'b'],
      }),
    );
  });

  it('measures modules do not import gate, verification, privacy, or claim-engine writers', () => {
    const measuresRoot = join(import.meta.dirname, '../src/measures');
    const forbidden = [
      /from\s+['"].*\/gate\/runtime/,
      /from\s+['"].*\/gate\/index/,
      /from\s+['"].*\/claim-engine\/pipeline/,
      /from\s+['"].*\/privacy\/vouchers/,
      /applyTransition/,
      /constructGateDecision/,
    ];
    const walk = (dir: string): string[] => {
      const out: string[] = [];
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) {
          walk(full).forEach((p) => out.push(p));
        } else if (entry.endsWith('.ts') && !entry.endsWith('.test.ts')) {
          out.push(full);
        }
      }
      return out;
    };
    for (const file of walk(measuresRoot)) {
      const source = readFileSync(file, 'utf8');
      for (const pattern of forbidden) {
        assert.equal(pattern.test(source), false, `${file} must not match ${pattern}`);
      }
    }
  });

  it('measure types avoid I4 forbidden field names', () => {
    const measuresRoot = join(import.meta.dirname, '../src/measures');
    const forbiddenName = /\b(rank|ranking|score|index|rating|grade)\s*[?!]?\s*:/i;
    const walk = (dir: string): string[] => {
      const out: string[] = [];
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) {
          walk(full).forEach((p) => out.push(p));
        } else if (entry.endsWith('.ts') && !entry.endsWith('.test.ts')) {
          out.push(full);
        }
      }
      return out;
    };
    for (const file of walk(measuresRoot)) {
      const lines = readFileSync(file, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('*')) {
          continue;
        }
        assert.equal(forbiddenName.test(line), false, `${file}: ${line}`);
      }
    }
  });
});