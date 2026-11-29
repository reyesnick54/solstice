import type { EmpMessageClassification } from './constants.ts';
import { lookupMessageTypeEntry, type EconomicMessageType } from './message-type-registry.ts';
import type { EmpDecryptedPayload } from './types.ts';

export function classifyEconomicMessage(
  messageType: EconomicMessageType,
  _payload?: EmpDecryptedPayload,
): EmpMessageClassification {
  const entry = lookupMessageTypeEntry(messageType);
  const raw = entry.defaultClassification;
  if (!isEmpClassification(raw)) {
    return 'INFORMATIONAL_COMMUNICATION';
  }
  return raw;
}

function isEmpClassification(value: string): value is EmpMessageClassification {
  return (
    value === 'INFORMATIONAL_COMMUNICATION' ||
    value === 'NON_BINDING_COMMERCIAL_PROPOSAL' ||
    value === 'FINANCIAL_AUTHORIZATION_REQUEST' ||
    value === 'CONTRACTUAL_ACCEPTANCE' ||
    value === 'INDEPENDENTLY_AUTHORIZED_INSTRUCTION' ||
    value === 'VERIFIED_SETTLEMENT_EVIDENCE'
  );
}

export function inferFinancialAuthorityFromMessageText(_text: string): false {
  return false;
}