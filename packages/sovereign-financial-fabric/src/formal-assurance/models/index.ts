import { modelCheckAgentMandate } from './agent-mandate.ts';
import { modelCheckEscBinding } from './esc-binding.ts';
import { modelCheckFinancialReservation } from './financial-reservation.ts';
import { modelCheckInstitutionalDepositClaims } from './institutional-deposit-claims.ts';
import { modelCheckNativeMonetarySupply } from './native-monetary-supply.ts';
import { modelCheckPeiConsumption } from './pei-consumption.ts';
import { modelCheckSettlementOrchestration } from './settlement-orchestration.ts';

export { modelCheckAgentMandate } from './agent-mandate.ts';
export { modelCheckEscBinding } from './esc-binding.ts';
export { modelCheckFinancialReservation } from './financial-reservation.ts';
export { modelCheckInstitutionalDepositClaims } from './institutional-deposit-claims.ts';
export { modelCheckNativeMonetarySupply } from './native-monetary-supply.ts';
export { modelCheckPeiConsumption } from './pei-consumption.ts';
export { modelCheckSettlementOrchestration } from './settlement-orchestration.ts';

export function runAllSff3FormalModelChecks() {
  return Object.freeze([
    modelCheckNativeMonetarySupply(),
    modelCheckFinancialReservation(),
    modelCheckSettlementOrchestration(),
    modelCheckInstitutionalDepositClaims(),
    modelCheckEscBinding(),
    modelCheckPeiConsumption(),
    modelCheckAgentMandate(),
  ]);
}