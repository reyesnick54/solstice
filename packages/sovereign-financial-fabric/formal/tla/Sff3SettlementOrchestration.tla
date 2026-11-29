---- MODULE Sff3SettlementOrchestration ----
(* Reference twin for SFF3_SETTLEMENT_ORCHESTRATION executable model. *)

EXTENDS Naturals

VARIABLES leg, hasAuthority, finalized, providerAcked, dependencySatisfied

Legs == {"PENDING", "RESERVED", "PROVIDER_ACK", "FINAL"}

Init ==
  /\ leg = "PENDING"
  /\ hasAuthority = FALSE
  /\ finalized = FALSE
  /\ providerAcked = FALSE
  /\ dependencySatisfied = FALSE

AuthorityRequired ==
  leg \in {"RESERVED", "FINAL"} => hasAuthority

ProviderAckNotFinality ==
  ~(providerAcked /\ finalized /\ leg = "PROVIDER_ACK")

====