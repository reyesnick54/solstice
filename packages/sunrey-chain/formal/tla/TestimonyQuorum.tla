----------------------------- MODULE TestimonyQuorum -----------------------------
EXTENDS FiniteSets, Naturals

CONSTANTS Custodians, Threshold

VARIABLES sharesHeld, usable, simulationOnly

Init ==
  /\ sharesHeld = {}
  /\ usable = FALSE
  /\ simulationOnly = TRUE

AssignShare ==
  /\ Cardinality(sharesHeld) < Cardinality(Custodians)
  /\ sharesHeld' = sharesHeld \union {CHOOSE c \in Custodians : c \notin sharesHeld}
  /\ usable' = FALSE
  /\ UNCHANGED simulationOnly

TryActivate ==
  /\ Cardinality(sharesHeld) >= Threshold
  /\ usable' = FALSE
  /\ UNCHANGED <<sharesHeld, simulationOnly>>

NoSubThresholdKey == Cardinality(sharesHeld) < Threshold => usable = FALSE

SimulationOnlyVault == simulationOnly = TRUE => ~usable

Spec == Init /\ [][Next]_<<sharesHeld, usable, simulationOnly>>
Next == AssignShare \/ TryActivate
=============================================================================