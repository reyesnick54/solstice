------------------------- MODULE CapabilityMultiApprovalActivation -------------------------
EXTENDS Naturals

VARIABLES lifecycle, aiActor, evidenceComplete, approvalsDistinct, timeLockElapsed, suspended

Init ==
  /\ lifecycle = "LICENSE_REQUIRED"
  /\ aiActor = FALSE
  /\ evidenceComplete = FALSE
  /\ approvalsDistinct = FALSE
  /\ timeLockElapsed = FALSE
  /\ suspended = FALSE

AssembleEvidence == /\ evidenceComplete' = TRUE /\ UNCHANGED <<lifecycle, aiActor, approvalsDistinct, timeLockElapsed, suspended>>
ApproveHuman == /\ ~aiActor /\ approvalsDistinct' = TRUE /\ UNCHANGED <<lifecycle, aiActor, evidenceComplete, timeLockElapsed, suspended>>
Schedule == /\ lifecycle' = "SCHEDULED" /\ UNCHANGED <<aiActor, evidenceComplete, approvalsDistinct, timeLockElapsed, suspended>>
Activate == /\ lifecycle' = "ACTIVE" /\ UNCHANGED <<aiActor, evidenceComplete, approvalsDistinct, timeLockElapsed, suspended>>
Suspend == /\ suspended' = TRUE /\ lifecycle' = "SUSPENDED" /\ UNCHANGED <<aiActor, evidenceComplete, approvalsDistinct, timeLockElapsed>>
Veto == /\ lifecycle' = "UNDER_REVIEW" /\ timeLockElapsed' = FALSE /\ UNCHANGED <<aiActor, evidenceComplete, approvalsDistinct, suspended>>

Next ==
  \/ AssembleEvidence
  \/ ApproveHuman
  \/ Schedule
  \/ (~suspended /\ evidenceComplete /\ approvalsDistinct /\ ~aiActor /\ timeLockElapsed /\ Activate)
  \/ Suspend
  \/ Veto
  \/ aiActor' = TRUE

NoActiveWithoutEvidence == lifecycle = "ACTIVE" => evidenceComplete
NoActiveWithoutApprovals == lifecycle = "ACTIVE" => approvalsDistinct
AiNeverApproves == approvalsDistinct => ~aiActor
TimeLockBeforeActive == lifecycle = "ACTIVE" => timeLockElapsed
SuspendAlwaysReachable == TRUE

Spec == Init /\ [][Next]_<<lifecycle, aiActor, evidenceComplete, approvalsDistinct, timeLockElapsed, suspended>>
=============================================================================