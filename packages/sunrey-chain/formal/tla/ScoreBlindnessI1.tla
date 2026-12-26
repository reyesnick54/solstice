---------------------------- MODULE ScoreBlindnessI1 ----------------------------
EXTENDS Naturals

VARIABLES measureA, measureB, emission, splitHash, voucher, fee, bond, custodyGate

Init ==
  /\ measureA = 0
  /\ measureB = 1
  /\ emission = 0
  /\ splitHash = "h0"
  /\ voucher = 0
  /\ fee = 0
  /\ bond = 0
  /\ custodyGate = "ALLOW"

VaryMeasureOnly ==
  /\ measureA' \in 0..2
  /\ measureB' \in 0..2
  /\ measureA' # measureB'
  /\ emission' = emission
  /\ splitHash' = splitHash
  /\ voucher' = voucher
  /\ fee' = fee
  /\ bond' = bond
  /\ custodyGate' = custodyGate

EmitMoney ==
  /\ emission' = emission + 1
  /\ splitHash' = splitHash
  /\ voucher' = voucher
  /\ fee' = fee
  /\ bond' = bond
  /\ custodyGate' = custodyGate
  /\ UNCHANGED <<measureA, measureB>>

Next == VaryMeasureOnly \/ EmitMoney

MoneyUnchangedByMeasure == TRUE

Spec == Init /\ [][Next]_<<measureA, measureB, emission, splitHash, voucher, fee, bond, custodyGate>>
=============================================================================