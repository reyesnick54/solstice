/**
 * SkyRey / CIP threat coverage register (engineering catalog, not external audit).
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { CIP_INVARIANT_IDS, type CipInvariantId } from '../invariants.ts';

export const SKYREY_THREAT_COVERAGE_VERSION = 'skyrey.threat_coverage.v1' as const;

export const SKYREY_CIP_SYSTEM_THREAT_MODEL_REL =
  'docs/architecture/threat-models/SKYREY_CIP_SYSTEM_THREAT_MODEL.md' as const;

export const SKYREY_TESTIMONY_THREAT_MODEL_REL =
  'docs/architecture/threat-models/SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md' as const;

export type SkyReyThreatCategory =
  | 'CIP_INVARIANT'
  | 'WAVE_EVIDENCE'
  | 'WAVE_CLAIM_ENGINE'
  | 'WAVE_POBV'
  | 'WAVE_PRIVACY'
  | 'WAVE_MEASURES'
  | 'WAVE_API'
  | 'WAVE_TESTIMONY'
  | 'CHAIN_SKYREY'
  | 'EXCHANGE_SKYREY';

export type SkyReyThreatCoverageRow = Readonly<{
  readonly threatId: string;
  readonly category: SkyReyThreatCategory;
  readonly title: string;
  readonly controls: readonly string[];
  readonly verificationEvidence: readonly string[];
  readonly relatedInvariant?: CipInvariantId;
  readonly docAnchor?: string;
}>;

const INV_EVIDENCE: Readonly<Record<CipInvariantId, readonly string[]>> = Object.freeze({
  I1_NO_SCORE_LINKED_REWARDS: Object.freeze([
    'tests/cip-invariant-i1-no-measure-to-money.test.ts',
    'packages/sunrey-chain/src/skyrey/emission/score-blindness.test.ts',
    'packages/sunrey-exchange/src/skyrey/i1-listing-guard.test.ts',
    'tools/architectural-linter/src/skyrey-constitution.test.ts',
  ]),
  I2_INSTITUTIONAL_SUBJECTS_ONLY: Object.freeze([
    'packages/civic-integrity/src/graph/denylist.ts',
    'tools/architectural-linter/src/skyrey-constitution.test.ts',
  ]),
  I3_NO_PERSON_BALLOT_REWARD_LINK: Object.freeze([
    'packages/civic-integrity/tests/wave6-verifier-identity.test.ts',
    'packages/civic-integrity/tests/wave7-linkability.test.ts',
    'packages/civic-integrity/tests/wave7-blind-vouchers.test.ts',
    'tools/architectural-linter/src/skyrey-constitution.test.ts',
  ]),
  I4_NO_COMPOSITE_RANKINGS: Object.freeze([
    'packages/civic-integrity/tests/wave9-integrity-api.test.ts',
    'tests/skyrey-integrity-gateway-routes.test.ts',
  ]),
  I5_AI_PROPOSES_GATE_DECIDES: Object.freeze([
    'packages/civic-integrity/src/claim-engine/isolation.test.ts',
    'packages/civic-integrity/src/status/transitions.test.ts',
    'packages/civic-integrity/tests/wave6-gate.test.ts',
    'tools/architectural-linter/src/skyrey-constitution.test.ts',
  ]),
  I6_APPEND_ONLY_REPRODUCIBLE: Object.freeze([
    'packages/civic-integrity/tests/wave4-evidence-rebuild.test.ts',
    'packages/civic-integrity/tests/wave4-evidence-determinism.test.ts',
  ]),
  I7_RIGHT_OF_REPLY: Object.freeze([
    'packages/civic-integrity/tests/wave9-right-of-reply.test.ts',
  ]),
});

function invariantRows(): readonly SkyReyThreatCoverageRow[] {
  return Object.freeze(
    CIP_INVARIANT_IDS.map((id) =>
      Object.freeze({
        threatId: `CIP-${id}`,
        category: 'CIP_INVARIANT' as const,
        title: `CIP invariant ${id}`,
        controls: Object.freeze(['Constitution guards', 'Domain tests', 'Score-blind emission path']),
        verificationEvidence: INV_EVIDENCE[id],
        relatedInvariant: id,
        docAnchor: SKYREY_CIP_SYSTEM_THREAT_MODEL_REL,
      }),
    ),
  );
}

const WAVE_ROWS: readonly SkyReyThreatCoverageRow[] = Object.freeze([
  Object.freeze({
    threatId: 'SKY-W4-FAKE-SOURCE',
    category: 'WAVE_EVIDENCE',
    title: 'Fake or unadmitted civic sources',
    controls: Object.freeze(['L0 admission registry', 'No fetch without admitted sourceId']),
    verificationEvidence: Object.freeze([
      'packages/civic-integrity/tests/wave4-evidence-rebuild.test.ts',
      'packages/civic-integrity/tests/wave4-observer-cells.test.ts',
    ]),
    docAnchor: 'docs/architecture/SKYREY_WAVE4_EVIDENCE.md',
  }),
  Object.freeze({
    threatId: 'SKY-W4-TAMPERED-STORAGE',
    category: 'WAVE_EVIDENCE',
    title: 'Tampered evidence storage or anchor mismatch',
    controls: Object.freeze(['Content-addressed snapshots', 'Merkle batches', 'Vault hash chain']),
    verificationEvidence: Object.freeze(['packages/civic-integrity/tests/wave4-evidence-determinism.test.ts']),
    relatedInvariant: 'I6_APPEND_ONLY_REPRODUCIBLE',
    docAnchor: 'docs/architecture/SKYREY_WAVE4_EVIDENCE.md',
  }),
  Object.freeze({
    threatId: 'SKY-W5-PROMPT-INJECTION',
    category: 'WAVE_CLAIM_ENGINE',
    title: 'Prompt injection via untrusted source text',
    controls: Object.freeze(['ai-runtime prompt boundaries', 'Strict proposal schema']),
    verificationEvidence: Object.freeze([
      'packages/civic-integrity/tests/wave5-claim-engine-e2e.test.ts',
      'tests/skyrey-wave5-claim-engine-prompt.test.ts',
    ]),
    relatedInvariant: 'I5_AI_PROPOSES_GATE_DECIDES',
    docAnchor: 'docs/architecture/SKYREY_WAVE5_CLAIM_ENGINE.md',
  }),
  Object.freeze({
    threatId: 'SKY-W6-GATE-BYPASS',
    category: 'WAVE_POBV',
    title: 'Malformed gate input or non-gate GateDecision construction',
    controls: Object.freeze(['src/gate sole constructor', 'PoBV commit-reveal', 'Assignment determinism']),
    verificationEvidence: Object.freeze([
      'packages/civic-integrity/tests/wave6-gate.test.ts',
      'packages/civic-integrity/tests/wave6-adversarial.test.ts',
      'packages/civic-integrity/tests/wave6-ballots.test.ts',
    ]),
    relatedInvariant: 'I5_AI_PROPOSES_GATE_DECIDES',
    docAnchor: 'docs/architecture/SKYREY_WAVE6_POBV.md',
  }),
  Object.freeze({
    threatId: 'SKY-W7-REIDENTIFICATION',
    category: 'WAVE_PRIVACY',
    title: 'Verifier or voucher linkability / DP budget exhaustion',
    controls: Object.freeze(['Participation tokens', 'Blind vouchers', 'SkyReyDpBudgetLedger']),
    verificationEvidence: Object.freeze([
      'packages/civic-integrity/tests/wave7-dp-budget.test.ts',
      'packages/civic-integrity/tests/wave7-linkability.test.ts',
    ]),
    relatedInvariant: 'I3_NO_PERSON_BALLOT_REWARD_LINK',
    docAnchor: 'docs/architecture/SKYREY_WAVE7_PRIVACY.md',
  }),
  Object.freeze({
    threatId: 'SKY-W8-SCORE-TO-MONEY',
    category: 'WAVE_MEASURES',
    title: 'Measure or lens output influences economics',
    controls: Object.freeze(['PUBLICATION_ENABLED false', 'Import boundaries', 'I1 linter']),
    verificationEvidence: Object.freeze([
      'packages/civic-integrity/tests/wave8-score-firewall.test.ts',
      'tests/cip-invariant-i1-no-measure-to-money.test.ts',
    ]),
    relatedInvariant: 'I1_NO_SCORE_LINKED_REWARDS',
    docAnchor: 'docs/architecture/SKYREY_WAVE8_MEASURES.md',
  }),
  Object.freeze({
    threatId: 'SKY-W9-API-ABUSE',
    category: 'WAVE_API',
    title: 'Integrity API ranking or envelope forgery',
    controls: Object.freeze(['cip.api_envelope.v1', 'I4 forbidden query params', 'Representative signing']),
    verificationEvidence: Object.freeze([
      'tests/cip-wave9-civic-api-conformance.test.ts',
      'packages/civic-integrity/tests/wave9-integrity-api.test.ts',
    ]),
    relatedInvariant: 'I4_NO_COMPOSITE_RANKINGS',
    docAnchor: 'docs/architecture/SKYREY_WAVE9_API_PLATFORM.md',
  }),
  Object.freeze({
    threatId: 'SKY-CH-EMIT-BYPASS',
    category: 'CHAIN_SKYREY',
    title: 'Unauthorized SkyRey emission or settlement anchor',
    controls: Object.freeze(['EvidenceAnchor family only', 'WISE score-blind emission', 'Testnet policy']),
    verificationEvidence: Object.freeze([
      'packages/sunrey-chain/src/skyrey/emission/score-blindness.test.ts',
      'tests/skyrey-wave3-exchange-rehearsal.test.ts',
    ]),
    relatedInvariant: 'I1_NO_SCORE_LINKED_REWARDS',
    docAnchor: 'docs/architecture/SKYREY_WAVE2_PROTOCOL.md',
  }),
]);

const TESTIMONY_COMPULSION_EVIDENCE: readonly (readonly string[])[] = Object.freeze([
  Object.freeze(['packages/civic-integrity/tests/wave10-threat-t1-sunrey-share-cap.test.ts']),
  Object.freeze(['packages/civic-integrity/tests/wave10-threat-t2-jurisdiction-quorum.test.ts']),
  Object.freeze(['packages/civic-integrity/tests/wave10-threat-t3-insider.test.ts']),
  Object.freeze(['packages/civic-integrity/tests/wave10-threat-t4-compromised-partner.test.ts']),
  Object.freeze(['packages/civic-integrity/tests/wave10-threat-t5-hndl.test.ts']),
  Object.freeze(['packages/civic-integrity/tests/wave10-threat-t6-reidentification.test.ts']),
  Object.freeze(['packages/civic-integrity/tests/wave10-threat-t7-traffic-analysis.test.ts']),
  Object.freeze(['packages/civic-integrity/tests/wave10-threat-t8-forged-package.test.ts']),
  Object.freeze(['packages/civic-integrity/tests/wave10-threat-t9-bad-share.test.ts']),
  Object.freeze(['packages/civic-integrity/tests/wave10-threat-t10-coercion.test.ts']),
]);

const TESTIMONY_TITLES = [
  'State compels SunRey custodian holdings',
  'Single-jurisdiction compulsion below Shamir threshold',
  'Malicious insider with two shares',
  'Compromised partner after submission',
  'Harvest-now-decrypt-later on sealed shares',
  'Re-identification from testimony aggregates',
  'Traffic analysis on public testimony metadata',
  'Forged or replayed testimony package',
  'Custodian returns bad Shamir share',
  'Witness coercion via on-chain identity',
] as const;

function testimonyRows(): readonly SkyReyThreatCoverageRow[] {
  return Object.freeze(
    TESTIMONY_TITLES.map((title, index) => {
      const n = index + 1;
      return Object.freeze({
        threatId: `TV-T${n}`,
        category: 'WAVE_TESTIMONY' as const,
        title,
        controls: Object.freeze([
          'TESTIMONY_VAULT_ENABLED false',
          'assertTestimonyVaultUsable',
          'Shamir 3-of-5',
          'Hash-only anchoring',
        ]),
        verificationEvidence: TESTIMONY_COMPULSION_EVIDENCE[index]!,
        docAnchor: SKYREY_TESTIMONY_THREAT_MODEL_REL,
      });
    }),
  );
}

let cachedRegistry: readonly SkyReyThreatCoverageRow[] | undefined;

export function buildSkyReyThreatCoverageRegistry(): readonly SkyReyThreatCoverageRow[] {
  if (cachedRegistry) {
    return cachedRegistry;
  }
  cachedRegistry = Object.freeze([
    ...invariantRows(),
    ...WAVE_ROWS,
    ...testimonyRows(),
    Object.freeze({
      threatId: 'TV-OPS-LIVE-ENABLE',
      category: 'WAVE_TESTIMONY',
      title: 'Operator enables testimony vault outside simulation',
      controls: Object.freeze(['LICENSE_REQUIRED capability', 'Posture check', 'Entrypoint gate']),
      verificationEvidence: Object.freeze([
        'packages/civic-integrity/tests/wave10-disabled-path.test.ts',
        'packages/civic-integrity/tests/wave10-entrypoint-gate.test.ts',
      ]),
      docAnchor: 'docs/architecture/SKYREY_WAVE10_TESTIMONY_VAULT.md',
    }),
  ]);
  return cachedRegistry;
}

export function listSkyReyThreatCoverageMissingEvidence(repoRoot: string): readonly string[] {
  const missing: string[] = [];
  for (const row of buildSkyReyThreatCoverageRegistry()) {
    for (const rel of row.verificationEvidence) {
      if (!existsSync(join(repoRoot, rel))) {
        missing.push(`${row.threatId}:${rel}`);
      }
    }
    if (row.docAnchor && !existsSync(join(repoRoot, row.docAnchor))) {
      missing.push(`${row.threatId}:doc:${row.docAnchor}`);
    }
  }
  for (const rel of [SKYREY_CIP_SYSTEM_THREAT_MODEL_REL, SKYREY_TESTIMONY_THREAT_MODEL_REL]) {
    if (!existsSync(join(repoRoot, rel))) {
      missing.push(`catalog:doc:${rel}`);
    }
  }
  return Object.freeze(missing);
}