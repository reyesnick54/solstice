# SkyRey authority keys (F1)

Status: implemented on the simulation testnet. Legal review state: RESEARCH_REQUIRED.

## What changed

Three SkyRey actions change civic state or SkyRey supply. Each one now needs a
**public key registered in canonical chain state**:

| Action | Where enforced | Registered key |
| --- | --- | --- |
| SkyRey settlement anchor (`SkyReySettlementAnchorPayload`) | `native-assets::apply_skyrey_settlement_anchor`: some transaction signer must be the registered key | `skyrey_settlement_authorities["skyrey.civic.settlement.authority.testnet"]` |
| Civic settlement reversal v2 | `native-assets::verify_civic_settlement_reversal_authorization`: the embedded authorization's `public_key` must be the registered key | same as above |
| Civic evidence / claim batch `EvidenceAnchor` (`sunrey.civic_integrity.*`, `cip.claim_proposal_batch.*`) | `execution::apply_evidence_anchor`: some transaction signer must be the registered key | `civic_evidence_anchor_authorities["skyrey.civic.evidence.anchor.authority.testnet"]` |

Admission (`validate_for_admission`, `validate_tx_static`) checks every
descriptor signature against that descriptor's `public_key`. The authority
check then compares that same key with the registered one. So:

- A self-generated key is always rejected, even when its signature is valid.
- `SignatureDescriptor.key_id` is a label only. Copying the authority's
  `key_id` gains nothing. The earlier key-id-only check could be spoofed
  this way.
- The registry lives in the native-asset ledger's canonical extension.
  `System/SET_OBJECT` writes only the general object namespace, so it cannot
  register an authority. The earlier object-store registry was writable that
  way.
- With no registered key, `require_skyrey_settlement_authority` and
  `require_civic_evidence_anchor_authority` now fail closed. Previously an
  empty registry accepted any key.

## Where the keys come from

`native-assets/src/skyrey_authorities.rs` holds a per-network manifest.
`NativeAssetLedger::for_network` installs it at genesis:

- `net_sunrey_testnet_1` and `net_sunrey_devnet_1` use simulation keys,
  derived like the development validator keys:
  `SHA-256("SUNREY_CONSENSUS_DEV_KEY_<label>_NOT_FOR_PRODUCTION")`. The labels
  are `skyrey-settlement-authority` and `civic-evidence-anchor-authority`.
  The pinned public keys are checked by
  `skyrey_authority_manifest_keys_match_dev_key_derivation`.
- All other networks get no authority, so anchors and reversals are rejected
  there. Production networks also never enable SkyRey emission.

**Before a public testnet:** replace both public keys with keys held by the
operator ceremony (HSM or MPC). Only the public key goes in the manifest; the
secret is never committed. Changing the manifest changes the testnet genesis
ledger, so it needs a new genesis.

## Tests

- `node/tests/skyrey_protocol.rs`:
  - `skyrey_anchor_without_registered_authority_rejected`
  - `skyrey_anchor_with_self_generated_key_rejected`
  - `skyrey_anchor_replayed_authorization_rejected`
  - `civic_evidence_anchor_key_id_spoof_rejected_uniformly`

  These run on four validators and assert uniform roots.
- `native-assets` unit tests:
  - `skyrey_reversal_with_self_generated_key_rejected`
  - `skyrey_anchor_rejected_without_registered_signer_and_registry_fails_closed`
  - `skyrey_authority_manifest_keys_match_dev_key_derivation`
- `execution` unit tests:
  - `civic_anchor_spoofed_key_id_rejected`
  - `civic_anchor_rejected_on_network_without_registered_authority`
  - `system_set_object_cannot_register_civic_authority`
- `node/tests/skyrey_civic_evidence_anchor.rs`:
  - `civic_evidence_anchor_spoofed_key_id_rejected`
