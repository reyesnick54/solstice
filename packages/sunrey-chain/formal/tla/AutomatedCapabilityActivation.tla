------------------------- MODULE AutomatedCapabilityActivation -------------------------
(* ADR-0059: a capability is active exactly when the registry allows it (customer money needs a
   licence), the deployment requests it with an operator, no kill switch covers it, and the build is
   a release build of main that is not a pull-request preview. No human approval step exists. *)
EXTENDS Naturals

VARIABLES fundsClass, licensed, requested, operator, killSwitch, build, preview, active

Builds == {"NONE", "BRANCH", "MAIN_SHORT_COMMIT", "MAIN"}
Vars == <<fundsClass, licensed, requested, operator, killSwitch, build, preview>>

Decide(fc, lic, req, op, ks, b, pr) ==
  /\ (fc = "COMPANY_TREASURY" \/ lic)
  /\ req /\ op /\ ~ks
  /\ b = "MAIN" /\ ~pr

Init ==
  /\ fundsClass = "COMPANY_TREASURY" /\ licensed = FALSE /\ requested = FALSE /\ operator = FALSE
  /\ killSwitch = FALSE /\ build = "NONE" /\ preview = FALSE
  /\ active = FALSE

Step ==
  /\ \/ /\ fundsClass' \in {"COMPANY_TREASURY", "CUSTOMER_FUNDS"} /\ UNCHANGED <<licensed, requested, operator, killSwitch, build, preview>>
     \/ /\ licensed' = ~licensed /\ UNCHANGED <<fundsClass, requested, operator, killSwitch, build, preview>>
     \/ /\ requested' = ~requested /\ UNCHANGED <<fundsClass, licensed, operator, killSwitch, build, preview>>
     \/ /\ operator' = ~operator /\ UNCHANGED <<fundsClass, licensed, requested, killSwitch, build, preview>>
     \/ /\ killSwitch' = ~killSwitch /\ UNCHANGED <<fundsClass, licensed, requested, operator, build, preview>>
     \/ /\ build' \in Builds /\ UNCHANGED <<fundsClass, licensed, requested, operator, killSwitch, preview>>
     \/ /\ preview' = ~preview /\ UNCHANGED <<fundsClass, licensed, requested, operator, killSwitch, build>>
  /\ active' = Decide(fundsClass', licensed', requested', operator', killSwitch', build', preview')

Next == Step

ActiveRequiresReleaseBuild == active => (build = "MAIN" /\ ~preview)
ActiveRequiresRequestAndOperator == active => (requested /\ operator)
KillSwitchWins == active => ~killSwitch
CustomerMoneyNeedsLicence == active => (fundsClass = "COMPANY_TREASURY" \/ licensed)
ChecksSufficeWithoutHumanApproval ==
  Decide(fundsClass, licensed, requested, operator, killSwitch, build, preview) => active

=============================================================================
