---- MODULE Sff3FinancialReservation ----
(* Reference specification twin for packages/sovereign-financial-fabric executable model.
   Bounded verification only; not whole-system proof. *)

EXTENDS Naturals

VARIABLES available, reserved, step

TypeOK ==
  /\ available \in 0..100
  /\ reserved \in 0..100
  /\ available + reserved <= 100
  /\ step \in 0..10

Init ==
  /\ available = 100
  /\ reserved = 0
  /\ step = 0

Acquire ==
  /\ step < 10
  /\ available >= 10
  /\ available' = available - 10
  /\ reserved' = reserved + 10
  /\ step' = step + 1

Release ==
  /\ step < 10
  /\ reserved >= 10
  /\ available' = available + 10
  /\ reserved' = reserved - 10
  /\ step' = step + 1

Next == Acquire \/ Release

Spec == Init /\ [][Next]_<<available, reserved, step>>

NoOverReservation == available + reserved <= 100

====