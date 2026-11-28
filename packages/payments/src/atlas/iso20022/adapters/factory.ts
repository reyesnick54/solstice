import type { InstitutionalFinancialMessage } from '../../canonical-message.ts';
import type { InstitutionMessageProfile } from '../../profiles/institution-profile.ts';
import { validationFailure } from '../../validation/rejection.ts';
import type { SafeXmlDocument } from '../../xml/safe-xml.ts';
import type { Iso20022MessageFamily } from '../families.ts';
import type { Iso20022SchemaVersion } from '../versions.ts';
import { SUPPORTED_VERSIONS_BY_FAMILY } from '../versions.ts';
import type { Iso20022BuildResult, Iso20022MessageAdapter, Iso20022ParseResult } from './types.ts';
import {
  buildMinimalIsoXml,
  formatMoneyMajorDecimal,
  parseCommonPaymentFields,
  paymentStatusFromDocument,
  statementMetaFromDocument,
} from './xml-common.ts';
import { escapeXmlText } from '../../xml/safe-xml.ts';

type FamilySpec = {
  readonly family: Iso20022MessageFamily;
  readonly rootLocalName: string;
  readonly isStatement: boolean;
};

const SPECS: readonly FamilySpec[] = [
  { family: 'pain.001', rootLocalName: 'Document', isStatement: false },
  { family: 'pain.002', rootLocalName: 'Document', isStatement: false },
  { family: 'pacs.008', rootLocalName: 'Document', isStatement: false },
  { family: 'pacs.009', rootLocalName: 'Document', isStatement: false },
  { family: 'pacs.002', rootLocalName: 'Document', isStatement: false },
  { family: 'pacs.004', rootLocalName: 'Document', isStatement: false },
  { family: 'camt.052', rootLocalName: 'Document', isStatement: true },
  { family: 'camt.053', rootLocalName: 'Document', isStatement: true },
  { family: 'camt.054', rootLocalName: 'Document', isStatement: true },
];

function createAdapter(spec: FamilySpec): Iso20022MessageAdapter {
  const supportedVersions = SUPPORTED_VERSIONS_BY_FAMILY[spec.family];
  return Object.freeze({
    family: spec.family,
    supportedVersions,
    parseInbound(
      document: SafeXmlDocument,
      declaredVersion: Iso20022SchemaVersion,
      profile: InstitutionMessageProfile,
      createdAt: string,
      originalPayloadSha256: string,
    ): Iso20022ParseResult {
      if (!profile.supportedFamilies.includes(spec.family)) {
        return {
          ok: false,
          failures: [validationFailure('PROFILE_VIOLATION', `${spec.family} not enabled for institution`, 'isoFamily')],
        };
      }
      const parsed = parseCommonPaymentFields({
        document,
        family: spec.family,
        version: declaredVersion,
        profile,
        createdAt,
        originalPayloadSha256,
      });
      if ('failures' in parsed) {
        return { ok: false, failures: parsed.failures };
      }
      const paymentStatus = spec.isStatement ? null : paymentStatusFromDocument(document);
      if (spec.isStatement) {
        const meta = statementMetaFromDocument(document);
        const message: InstitutionalFinancialMessage = {
          ...parsed.message,
          settlementReferences: Object.freeze([
            ...parsed.message.settlementReferences,
            ...(meta.statementId ? [meta.statementId] : []),
            ...(meta.sequence ? [`seq:${meta.sequence}`] : []),
          ]),
          creditorReference: meta.accountId,
        };
        return { ok: true, family: spec.family, version: declaredVersion, message, paymentStatus: null };
      }
      return {
        ok: true,
        family: spec.family,
        version: declaredVersion,
        message: parsed.message,
        paymentStatus,
      };
    },
    buildOutbound(
      message: InstitutionalFinancialMessage,
      profile: InstitutionMessageProfile,
      version: Iso20022SchemaVersion,
      extra?: Readonly<Record<string, string>>,
    ): Iso20022BuildResult {
      if (!supportedVersions.includes(version)) {
        return { ok: false, failures: [validationFailure('UNSUPPORTED_VERSION', version, 'isoVersion')] };
      }
      const status = extra?.TxSts ?? extra?.GrpSts ?? 'RCVD';
      const outboundMessageId = extra?.MsgId ?? message.messageId;
      const amountXml =
        message.amount && message.currency
          ? `<InstdAmt Ccy="${escapeXmlText(message.currency)}">${escapeXmlText(formatMoneyMajorDecimal(message.amount))}</InstdAmt>`
          : '';
      const body = [
        '<GrpHdr>',
        `<MsgId>${escapeXmlText(outboundMessageId)}</MsgId>`,
        `<CreDtTm>${escapeXmlText(message.createdAt)}</CreDtTm>`,
        '</GrpHdr>',
        '<CstmrCdtTrfInitn>',
        '<PmtInf>',
        message.instructionId ? `<PmtInfId>${escapeXmlText(message.instructionId)}</PmtInfId>` : '',
        message.endToEndId ? `<EndToEndId>${escapeXmlText(message.endToEndId)}</EndToEndId>` : '',
        amountXml,
        message.remittanceInformation
          ? `<RmtInf><Ustrd>${escapeXmlText(message.remittanceInformation)}</Ustrd></RmtInf>`
          : '',
        spec.family.includes('002') || spec.family === 'pain.002' || spec.family === 'pacs.002'
          ? `<TxSts>${escapeXmlText(status)}</TxSts>`
          : '',
        '</PmtInf>',
        '</CstmrCdtTrfInitn>',
      ].join('');
      const xml = buildMinimalIsoXml({ version, rootLocalName: spec.rootLocalName, body });
      return { ok: true, xml, version };
    },
  });
}

export const ISO20022_ADAPTERS: Readonly<Record<Iso20022MessageFamily, Iso20022MessageAdapter>> = Object.freeze(
  Object.fromEntries(SPECS.map((spec) => [spec.family, createAdapter(spec)])) as [
    Iso20022MessageFamily,
    Iso20022MessageAdapter,
  ][],
);

export function getIso20022Adapter(family: Iso20022MessageFamily): Iso20022MessageAdapter {
  return ISO20022_ADAPTERS[family];
}