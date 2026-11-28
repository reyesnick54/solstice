import { asCurrencyCode, isCurrencyCode } from '../../../../../domain/src/currency.ts';
import { asUtcInstant } from '../../../../../domain/src/time.ts';
import { Money } from '../../../../../money/src/money.ts';
import { freezeInstitutionalFinancialMessage } from '../../canonical-message.ts';
import type { InstitutionalFinancialMessage } from '../../canonical-message.ts';
import type { InstitutionMessageProfile } from '../../profiles/institution-profile.ts';
import { validationFailure } from '../../validation/rejection.ts';
import type { AtlasValidationFailure } from '../../validation/rejection.ts';
import { collectElementTexts, escapeXmlText, findFirstElement, type SafeXmlDocument, type XmlElement } from '../../xml/safe-xml.ts';
import type { Iso20022MessageFamily } from '../families.ts';
import type { Iso20022SchemaVersion } from '../versions.ts';
import { isSupportedIso20022Version } from '../versions.ts';

export function detectSchemaVersion(document: SafeXmlDocument): string | null {
  const root = document.root;
  if (!root) {
    return null;
  }
  return root.attributes['xmlns']?.split(':').pop() ?? root.name;
}

export function parseCommonPaymentFields(input: {
  readonly document: SafeXmlDocument;
  readonly family: Iso20022MessageFamily;
  readonly version: Iso20022SchemaVersion;
  readonly profile: InstitutionMessageProfile;
  readonly createdAt: string;
  readonly originalPayloadSha256: string;
  readonly paymentStatus?: string | null;
}): { readonly message: InstitutionalFinancialMessage } | { readonly failures: readonly AtlasValidationFailure[] } {
  if (!isSupportedIso20022Version(input.family, input.version)) {
    return { failures: [validationFailure('UNSUPPORTED_VERSION', `unsupported version ${input.version}`, 'isoVersion')] };
  }

  const texts = collectElementTexts(input.document.root);
  const instdAmtEl = findFirstElement(input.document.root, 'InstdAmt');
  const messageId = texts.MsgId ?? texts.Id ?? texts.BizMsgIdr;
  const instructionId = texts.InstrId ?? null;
  const endToEndId = texts.EndToEndId ?? null;
  const debtorReference = texts.DbtrRef ?? texts.DebtorReference ?? null;
  const creditorReference = texts.CdtrRef ?? texts.CreditorReference ?? null;
  const remittance = texts.Ustrd ?? texts.RmtInf ?? null;
  const reqExecDate = texts.ReqdExctnDt ?? texts.IntrBkSttlmDt ?? null;
  const currencyRaw = instdAmtEl?.attributes.Ccy ?? texts.Ccy ?? texts.InstdAmtCcy;
  const amountRaw = instdAmtEl?.text ?? texts.InstdAmt ?? texts.Amt ?? texts.TtlAmt;

  const failures: AtlasValidationFailure[] = [];
  if (!messageId) {
    failures.push(validationFailure('MISSING_MANDATORY_FIELD', 'MsgId is required', 'MsgId'));
  }

  let currency = null;
  if (currencyRaw && isCurrencyCode(currencyRaw)) {
    currency = asCurrencyCode(currencyRaw);
  } else if (currencyRaw) {
    failures.push(validationFailure('INVALID_CURRENCY', `invalid currency ${currencyRaw}`, 'currency'));
  }

  let amount: Money | null = null;
  if (amountRaw && currency) {
    try {
      amount = parseDecimalAmountToMoney(amountRaw, currency);
    } catch (cause) {
      failures.push(
        validationFailure('INVALID_AMOUNT', cause instanceof Error ? cause.message : 'invalid amount', 'amount'),
      );
    }
  }

  const settlementRefs: string[] = [];
  if (texts.TxId) {
    settlementRefs.push(texts.TxId);
  }
  if (texts.AcctSvcrRef) {
    settlementRefs.push(texts.AcctSvcrRef);
  }

  if (failures.length > 0) {
    return { failures: Object.freeze(failures) };
  }

  const message = freezeInstitutionalFinancialMessage({
    messageId: messageId!,
    institutionId: input.profile.institutionId,
    instructionId,
    endToEndId,
    debtorReference,
    creditorReference,
    amount,
    currency,
    requestedExecutionDate: reqExecDate,
    settlementReferences: settlementRefs,
    remittanceInformation: remittance,
    regulatoryMetadata: Object.freeze({}),
    createdAt: asUtcInstant(input.createdAt),
    isoFamily: input.family,
    isoVersion: input.version,
    originalPayloadSha256: input.originalPayloadSha256,
    lineageParentMessageId: null,
  });

  return { message };
}

export function parseDecimalAmountToMoney(amountText: string, currency: string): Money {
  const trimmed = amountText.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error('amount must be a decimal string without exponent');
  }
  const [whole, fraction = ''] = trimmed.split('.');
  const frac = (fraction + '00').slice(0, 2);
  const minor = BigInt(whole) * 100n + BigInt(frac.length > 0 ? frac : '0');
  return Money.fromMinorUnits(minor, currency);
}

export function formatMoneyMajorDecimal(amount: Money): string {
  const negative = amount.minorUnits < 0n;
  const abs = negative ? -amount.minorUnits : amount.minorUnits;
  const whole = abs / 100n;
  const frac = abs % 100n;
  const fracStr = frac.toString().padStart(2, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${fracStr}`;
}

export function buildMinimalIsoXml(input: {
  readonly version: Iso20022SchemaVersion;
  readonly rootLocalName: string;
  readonly body: string;
}): string {
  const ns = `urn:iso:std:iso:20022:tech:xsd:${input.version}`;
  return `<?xml version="1.0" encoding="UTF-8"?><${input.rootLocalName} xmlns="${escapeXmlText(ns)}">${input.body}</${input.rootLocalName}>`;
}

export function paymentStatusFromDocument(document: SafeXmlDocument): string | null {
  const root = document.root;
  if (!root) {
    return null;
  }
  const texts = collectElementTexts(root);
  return texts.TxSts ?? texts.GrpSts ?? texts.Sts ?? null;
}

export function statementMetaFromDocument(document: SafeXmlDocument): {
  readonly accountId: string | null;
  readonly sequence: string | null;
  readonly statementId: string | null;
} {
  const texts = collectElementTexts(document.root);
  const acctId = findFirstElement(document.root, 'Acct');
  const acctText = acctId ? findFirstElement(acctId, 'Id')?.text : null;
  return {
    accountId: acctText ?? texts.IBAN ?? null,
    sequence: texts.ElctrncSeqNb ?? texts.LglSeqNb ?? null,
    statementId: texts.StmtId ?? texts.MsgId ?? null,
  };
}

export function firstChildText(el: XmlElement | null, local: string): string | null {
  if (!el) {
    return null;
  }
  const target = findFirstElement(el, local);
  return target?.text.length ? target.text : null;
}