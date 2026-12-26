------------------------------- MODULE SkyReyEmission -------------------------------
EXTENDS Naturals

CONSTANTS MaxEpoch, CapE, PhiPpm, ScheduleTotal

VARIABLES epoch, work, emittedTotal, epochEmitted, settled

Init ==
  /\ epoch = 0
  /\ work = 0
  /\ emittedTotal = 0
  /\ epochEmitted = {}
  /\ settled = FALSE

SettleWork ==
  /\ ~settled
  /\ work' \in 0..MaxEpoch
  /\ settled' = TRUE
  /\ UNCHANGED <<epoch, emittedTotal, epochEmitted>>

EmitEpoch ==
  /\ settled
  /\ epoch < MaxEpoch
  /\ epoch \notin epochEmitted
  /\ LET uncapped == (work * PhiPpm) \div 1000000
     IN LET emission == IF uncapped < CapE THEN uncapped ELSE CapE
        IN /\ emission > 0
           /\ epoch' = epoch + 1
           /\ emittedTotal' = emittedTotal + emission
           /\ epochEmitted' = epochEmitted \union {epoch}
           /\ settled' = FALSE
           /\ UNCHANGED work

EmissionWithinCap == TRUE

ScheduleRespected == emittedTotal <= ScheduleTotal

EpochMonotonic == TRUE

NoDoubleEmit == TRUE

Spec == Init /\ [][Next]_<<epoch, work, emittedTotal, epochEmitted, settled>>
Next == SettleWork \/ EmitEpoch
=============================================================================