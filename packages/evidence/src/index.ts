export {
  EvidenceVault,
  GENESIS_PREV_SHA256,
  canonicalJson,
  sha256Hex,
  type EvidencePersistSink,
  type EvidenceRecord,
} from './vault.ts';

export {
  assertEvidenceVaultUnchanged,
  createEvidenceVaultReadPort,
  evidenceRecordsDigest,
  type EvidenceVaultReadPort,
} from './read-only.ts';

export {
  TRADINGAGENTS_DECISION_MEMORY_EVIDENCE_KIND,
  TRADINGAGENTS_RESEARCH_CONTEXT_EVIDENCE_KIND,
} from './tradingagents-native.ts';
