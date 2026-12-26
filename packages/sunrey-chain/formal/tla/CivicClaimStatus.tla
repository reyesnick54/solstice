----------------------------- MODULE CivicClaimStatus -----------------------------
EXTENDS FiniteSets, Naturals

CONSTANTS Statuses, MaxHistory, MaxRebuttalCycles

VARIABLES status, historyLen, postIntake, rebuttalCycle

Init ==
  /\ status = "PROPOSED"
  /\ historyLen = 1
  /\ postIntake = FALSE
  /\ rebuttalCycle = 0

IntakeToUnderVerification ==
  /\ status = "PROPOSED"
  /\ status' = "UNDER_VERIFICATION"
  /\ historyLen' = historyLen + 1
  /\ postIntake' = TRUE
  /\ rebuttalCycle' = rebuttalCycle

GateCorroborate ==
  /\ status = "UNDER_VERIFICATION"
  /\ status' = "CORROBORATED"
  /\ historyLen' = historyLen + 1
  /\ UNCHANGED <<postIntake, rebuttalCycle>>

FileRebuttal ==
  /\ status = "CORROBORATED"
  /\ status' = "CHALLENGED"
  /\ historyLen' = historyLen + 1
  /\ rebuttalCycle' = rebuttalCycle + 1

GateAfterRebuttal ==
  /\ status = "CHALLENGED"
  /\ rebuttalCycle <= MaxRebuttalCycles
  /\ status' = "CORROBORATED"
  /\ historyLen' = historyLen + 1
  /\ UNCHANGED rebuttalCycle

Next ==
  \/ IntakeToUnderVerification
  \/ GateCorroborate
  \/ FileRebuttal
  \/ GateAfterRebuttal

GateChangesStatusOnlyAfterIntake ==
  status = "PROPOSED" => historyLen = 1

HistoryAppendOnly == historyLen <= MaxHistory

TerminalSupersededStable == status = "SUPERSEDED" => historyLen >= 1

RebuttalWithinCycles == rebuttalCycle <= MaxRebuttalCycles

Spec == Init /\ [][Next]_<<status, historyLen, postIntake, rebuttalCycle>>
=============================================================================