import { asCurrencyCode, isCurrencyCode } from '../../../../domain/src/currency.ts';
import type { Money } from '../../../../money/src/money.ts';

import type { InstitutionalFinancialMessage } from '../canonical-message.ts';
import type { InstitutionMessageProfile } from '../profiles/institution-profile.ts';
import type { AtlasValidationFailure } from './rejection.ts';
import { validationFailure } from './rejection.ts';

export type MessageValidationContext = {
  readonly profile: InstitutionMessageProfile;
  readonly seenMessageIds: ReadonlySet<string>;
  readonly allowedParticipantIds: ReadonlySet<string>;
  readonly statementMessage?: boolean;
};

export function validateInstitutionalFinancialMessage(
  message: InstitutionalFinancialMessage,
  context: MessageValidationContext,
): readonly AtlasValidationFailure[] {
  const failures: AtlasValidationFailure[] = [];

  if (!message.messageId || message.messageId.trim().length === 0) {
    failures.push(validationFailure('MISSING_MANDATORY_FIELD', 'messageId is required', 'messageId'));
  } else if (context.seenMessageIds.has(message.messageId)) {
    failures.push(validationFailure('DUPLICATE_MESSAGE_ID', `duplicate message id ${message.messageId}`, 'messageId'));
  }

  if (!message.institutionId || message.institutionId.trim().length === 0) {
    failures.push(validationFailure('MISSING_MANDATORY_FIELD', 'institutionId is required', 'institutionId'));
  } else if (!context.allowedParticipantIds.has(message.institutionId)) {
    failures.push(
      validationFailure('UNAUTHORIZED_PARTICIPANT', `institution ${message.institutionId} is not authorized`, 'institutionId'),
    );
  }

  if (message.currency !== null && !isCurrencyCode(message.currency)) {
    failures.push(validationFailure('INVALID_CURRENCY', 'currency must be ISO 4217', 'currency'));
  } else if (message.currency !== null) {
    const code = message.currency;
    if (!context.profile.allowedCurrencies.includes(code)) {
      failures.push(validationFailure('PROFILE_VIOLATION', `currency ${code} not permitted for institution profile`, 'currency'));
    }
  }

  if (message.amount !== null) {
    const amountFailure = validateMoneyAmount(message.amount, message.currency);
    if (amountFailure) {
      failures.push(amountFailure);
    }
  } else if (context.profile.requiresAmount && !context.statementMessage) {
    failures.push(validationFailure('MISSING_MANDATORY_FIELD', 'amount is required by institution profile', 'amount'));
  }

  if (context.profile.requiresEndToEndId && !context.statementMessage && !message.endToEndId) {
    failures.push(validationFailure('MISSING_MANDATORY_FIELD', 'endToEndId is required by institution profile', 'endToEndId'));
  }

  if (message.instructionId && message.endToEndId && message.instructionId === message.endToEndId && context.profile.disallowIdenticalInstructionAndE2E) {
    failures.push(
      validationFailure(
        'INCONSISTENT_TRANSACTION_REF',
        'instructionId must differ from endToEndId',
        'endToEndId',
      ),
    );
  }

  if (!context.statementMessage) {
    for (const field of context.profile.mandatoryFields) {
      const value = (message as Record<string, unknown>)[field];
      if (value === null || value === undefined || (typeof value === 'string' && value.trim().length === 0)) {
        failures.push(validationFailure('MISSING_MANDATORY_FIELD', `${field} is required by institution profile`, field));
      }
    }
  }

  return Object.freeze(failures);
}

function validateMoneyAmount(amount: Money, currency: InstitutionalFinancialMessage['currency']): AtlasValidationFailure | null {
  if (amount.minorUnits < 0n) {
    return validationFailure('INVALID_AMOUNT', 'amount must be non-negative', 'amount');
  }
  if (amount.minorUnits === 0n) {
    return validationFailure('INVALID_AMOUNT', 'amount must be greater than zero', 'amount');
  }
  if (currency !== null) {
    try {
      const branded = asCurrencyCode(amount.currency);
      if (branded !== currency) {
        return validationFailure('INCONSISTENT_TRANSACTION_REF', 'amount currency does not match message currency', 'currency');
      }
    } catch {
      return validationFailure('INVALID_CURRENCY', 'amount currency is invalid', 'currency');
    }
  }
  return null;
}