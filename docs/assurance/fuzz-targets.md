# Fuzz and property target inventory

Statuses are engineering coverage, not a verification certificate.

| Subsystem | Target | Status | Notes |
| --- | --- | --- | --- |
| protocol | EnvelopeV1 decode | IMPLEMENTED | TS `decode`, Rust `UnsignedTransaction`/`SignedTransaction` |
| protocol | canonical tx encoding | IMPLEMENTED | encode + one-byte mutation |
| protocol | protobuf unknown fields | IMPLEMENTED | `injectUnknownField` rejected |
| protocol | schema version | IMPLEMENTED | invalid version rejected |
| protocol | authentication descriptors | IMPLEMENTED | security fixtures |
| protocol | signature envelopes | IMPLEMENTED | malleability + downgrade |
| protocol | addresses | IMPLEMENTED | TS parse/encode; Rust `parse_address` |
| protocol | account descriptors | IMPLEMENTED | wallet authorization properties |
| protocol | native asset / fee / governance / validator / oracle / productive / machine / interop payloads | IMPLEMENTED | family decode + corpus |
| block | BlockHeader / BlockBody / roots / validator-set hash / commit cert / evidence / version / param hash | IMPLEMENTED | Rust header decode + consensus cert fuzz |
| consensus | Proposal / Prevote / Precommit / CommitCertificate / VoteSet / RoundState / WAL | IMPLEMENTED | existing + new cargo-fuzz; campaign |
| consensus | invalid/duplicate/wrong H/R/set/network; NIL; <2/3 | IMPLEMENTED | TS model + Rust `VoteSet` |
| consensus | one honest validator no equivocation; no two valid commits; height monotonic; lock preserved | IMPLEMENTED | campaign + harness |
| signer | proposal/prevote/precommit/restart/WAL/remote retry | IMPLEMENTED | `DurableSignerSafety` + Rust store |
| assets | issued − burned = circulating + locked | IMPLEMENTED | TS book + Rust `NativeAssetLedger` |
| fees | actual ≤ max; reserved = charged + released; disposition; no partial apply; overflow; unsupported asset | IMPLEMENTED | `FeeEngine` + Rust `FeeSchedule` |
| wallet | insufficient / duplicate / revoked / historic / mandate / watch-only | IMPLEMENTED | `authorizeAccountAction` + Rust `authorize` |
| oracle | order-independent aggregation; quorum; stale; units; duplicate provider; conflict | IMPLEMENTED | median properties; engine unit tests remain canonical for quorum |
| moonrey | no double issue; fingerprint order; capacity/output/delivery; caps; formula; supply | IMPLEMENTED | formula + fingerprint + supply |
| machine | capability / spend / resource / no validator / escrow / partial / revoke | IMPLEMENTED | `MachineEconomyEngine` |
| exchange | reserved+available+pending; no overfill; no double settle; atomic DVP; cancel remainder | IMPLEMENTED | `tests/assurance/exchange.test.ts` |
| exchange | ineligible / expired right / revoked consent / compute partial | PARTIAL | covered by existing universal-exchange unit tests; smoke does not regenerate every family |
| interop | headers/proofs/connections/channels/packets/acks/timeouts/updates | IMPLEMENTED | `InteropEngine` + Rust ledger invariant |
| differential | fees, mulDiv, formula, fingerprint, median, addresses, fees, quantities | IMPLEMENTED | shared JSON; address payload class encoding is PARTIAL across languages |
| state-root | multi-replica sequences | IMPLEMENTED | economic campaign replicas |
| replay | `sunrey-test replay` | IMPLEMENTED | TS CLI + Rust bin |
| resource exhaustion | oversized / nested / huge counts / future height | IMPLEMENTED | explicit bounds in protocol fuzz |
| civic | `civic.codec.length_prefix` — u32-BE length prefix, domain-separated digests, lone-surrogate refusal | IMPLEMENTED | `packages/civic-integrity/src/assurance/fuzz/civic-fuzz.ts` |
| civic | `civic.instant.canonical` — canonical UTC instants are idempotent; others refused | IMPLEMENTED | same |
| civic | `civic.json.bounds` — oversized and over-nested JSON refused before parsing | IMPLEMENTED | `src/api/input-bounds.ts` |
| civic | `civic.api.request_context` — asOf / mode / cursor / page-size parsing | IMPLEMENTED | same |
| civic | `civic.api.i4_query_guard` — every I4 forbidden query parameter refused (any case) | IMPLEMENTED | same |
| civic | `civic.api.pagination_cursor` — round trip, integrity digest, size limit | IMPLEMENTED | same |
| civic | `civic.api.export_cursor` — round trip; malformed cursors refused, never reset to 0 | IMPLEMENTED | same |
| civic | `civic.measures.export_cursor` — round trip; extra fields refused | IMPLEMENTED | same |
| civic | `civic.events.resume` — Last-Event-ID / fromSequence / subscribe never throw; list limits | IMPLEMENTED | same |
| civic | `civic.api.subject_representative_signature` — one-field mutations of a signed request refused | IMPLEMENTED | same |
| civic | `civic.verifier.envelope` — one-field and truncation mutations refused | IMPLEMENTED | same |
| civic | `civic.verifier.inclusion` — leaf / root / sibling / count mutations refused | IMPLEMENTED | same |
| civic | `civic.verification.ballot_commit_reveal` — malformed commits and reveals refused; store unchanged | IMPLEMENTED | same |
| civic | `civic.testimony.release_schema` — random objects never validate as DP releases | IMPLEMENTED | same |
| civic | `civic.testimony.log_inclusion` — RFC 9162 inclusion mutations refused | IMPLEMENTED | same |
| civic | `civic.testimony.shamir_combine` — 3-of-5 recovers; 2 shares, duplicates and tampered shares never recover | IMPLEMENTED | same |
| civic | `civic.status.random_walk` — claim status random walks stay on the allowed table | IMPLEMENTED | `src/assurance/fuzz/property-sequences.ts` |
| civic | gate inputs (full epoch) | PARTIAL | adversarial gate inputs are exercised by the P11.6 brigading campaign (`src/assurance/brigading-campaign.ts`), not by a byte-level fuzz target |
| civic | Claim Engine model output | PARTIAL | covered by the Wave 5 strict-schema parser tests; no byte-level fuzz target yet |
| civic differential | envelope + inclusion verifiers: TypeScript, browser, Rust | IMPLEMENTED | corpus `tests/assurance/corpus/skyrey/civic-verifier-differential-v1.json`; Rust `crates/sdk/tests/civic_differential_corpus.rs` |
| civic regressions | permanent replay cases | IMPLEMENTED | `tests/assurance/corpus/skyrey/regressions-v1.json`, replayed by `tests/skyrey-fuzz.test.ts` |
| skyrey chain payloads | EvidenceAnchor civic purposes, EMIT_EPOCH, voucher redemption | IMPLEMENTED | `crates/assurance/tests/skyrey_civic_payload_fuzz.rs` (256 cases, fixed seed) |
| civic formal | CIVIC_CLAIM_STATUS, SKYREY_EMISSION, SCORE_BLINDNESS_I1, TESTIMONY_QUORUM | IMPLEMENTED | chain formal registry; see `docs/assurance/skyrey-formal-models.md` |

Civic targets use the same FUZZ_SMOKE / FUZZ_EXTENDED profiles (48 / 256 cases per target; three heavier
targets run one eighth of that) with seed 1102 by default (`FUZZ_SEED` overrides). The run summary states
"no failure found in N cases with seed S".

Property counts (smoke profile, seed 56):

- TypeScript protocol mutations: 48
- TypeScript economic/wallet/oracle/MoonRey cases: 48 each family in the suite
- TypeScript consensus events: 96
- TypeScript economic campaign operations: 256 in the unit test, 512 in CLI smoke
- Rust proptest cases: 32 per property
- Rust economic campaign: 2048 operations
- Differential shared cases: 7 checked-in + 32 generated
