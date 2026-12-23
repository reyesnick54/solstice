/** Domain-separation tags for CIP canonical wire formats (Wave 0, version 1). */

export const CIVIC_WIRE_FORMAT_VERSION = 1 as const;

export const CIVIC_HASH_DOMAINS = [
  'sunrey/civic/evidence/v1',
  'sunrey/civic/claim/v1',
  'sunrey/civic/claim_proposal_body/v1',
  'sunrey/civic/claim_challenge_bond/v1',
  'sunrey/civic/gate_decision/v1',
  'sunrey/civic/bridging_model/v1',
  'sunrey/civic/evidence_batch_leaf/v1',
  'sunrey/civic/source_version/v1',
  'sunrey/civic/ballot_commitment/v1',
  'sunrey/civic/verification_epoch_root/v1',
  'sunrey/civic/status_transition/v1',
  'sunrey/civic/rebuttal_anchor/v1',
  'sunrey/civic/rebuttal_body/v1',
  'sunrey/civic/emission_record/v1',
  'sunrey/civic/settlement_root/v1',
  'sunrey/civic/commitment/v1',
  'sunrey/civic/ceg_edge/v1',
  'sunrey/civic/ceg_graph_root/v1',
  'sunrey/civic/ceg_node/v1',
  'sunrey/civic/evidence_batch_internal/v1',
  'sunrey/civic/evidence_batch_root/v1',
  'sunrey/civic/extracted_text/v1',
  'sunrey/civic/snapshot_content/v1',
  'sunrey/civic/text_excerpt/v1',
  'sunrey/civic/translation_link/v1',
  'sunrey/civic/translation_record/v1',
  'sunrey/civic/conduct_event/v1',
  'sunrey/civic/conduct_link/v1',
  'sunrey/civic/ceg_snapshot/v1',
  'sunrey/civic/ceg_node_revision/v1',
  'sunrey/civic/ceg_edge_revision/v1',
  'sunrey/civic/claim_engine_proposal_binding/v1',
  'sunrey/civic/claim_proposal_batch_leaf/v1',
  'sunrey/civic/claim_engine_record/v1',
  'sunrey/civic/gold_set_item/v1',
  'sunrey/civic/gold_set_release/v1',
  'sunrey/civic/calibration_split_manifest/v1',
  'sunrey/civic/model_release_report/v1',
  'sunrey/civic/model_metrics_stratum/v1',
  'sunrey/civic/review_task/v1',
  'sunrey/civic/review_action/v1',
  'sunrey/civic/review_work_item/v1',
  'sunrey/civic/calibration_set/v1',
  'sunrey/civic/calibration_table/v1',
  'sunrey/civic/abstention_thresholds/v1',
  'sunrey/civic/observer_registry_event/v1',
  'sunrey/civic/observer_attestation/v1',
  'sunrey/civic/observer_corroboration/v1',
  'sunrey/civic/verifier_credential/v1',
  'sunrey/civic/verifier_pseudonym/v1',
  'sunrey/civic/epoch_pseudonym/v1',
  'sunrey/civic/nullifier/v1',
  'sunrey/civic/verifier_issuer_registry_event/v1',
  'sunrey/civic/epoch_verifier_registration/v1',
  'sunrey/civic/bridge_model/v1',
  'sunrey/civic/bridge_model_folded/v1',
  'sunrey/civic/track_record/v1',
  'sunrey/civic/trusted_core_membership/v1',
  'sunrey/civic/genesis_core_list/v1',
  'sunrey/civic/collusion_epoch/v1',
] as const;

export type CivicHashDomain = (typeof CIVIC_HASH_DOMAINS)[number];

export function assertCivicHashDomain(domain: string): asserts domain is CivicHashDomain {
  if (!(CIVIC_HASH_DOMAINS as readonly string[]).includes(domain)) {
    throw new TypeError(`unknown CIP hash domain ${domain}`);
  }
}