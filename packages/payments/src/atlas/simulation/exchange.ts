import { FrozenClock } from '../../../../config/src/clock.ts';
import { EvidenceVault } from '../../../../evidence/src/vault.ts';
import { asUtcInstant } from '../../../../domain/src/time.ts';

import { freezeInstitutionalFinancialMessage, type InstitutionalFinancialMessage } from '../canonical-message.ts';
import { AtlasInstitutionalIntegrationGateway } from '../gateway.ts';
import { SIM_EU_SEPA_PROFILE, SIM_US_CORRESPONDENT_PROFILE } from '../profiles/fixtures.ts';
import { StatementIngestionEngine } from '../statement-ingestion.ts';
import { SIM_PAYMENT_REQUEST, SIM_STATEMENT_ACCOUNT } from './fixtures.ts';

export const ATLAS_SIM_SCENARIO_STEPS = [
  'PAYMENT_REQUEST',
  'PAYMENT_ACCEPTANCE',
  'PENDING_EXECUTION',
  'SETTLEMENT_CONFIRMATION',
  'ACCOUNT_STATEMENT_UPDATE',
  'RECONCILIATION',
  'PAYMENT_RETURN',
] as const;

export type AtlasSimScenarioStep = (typeof ATLAS_SIM_SCENARIO_STEPS)[number];

export type AtlasSimulatedExchangeResult = {
  readonly steps: Readonly<Record<AtlasSimScenarioStep, { readonly ok: boolean; readonly detail: string }>>;
  readonly lineageDepth: number;
  readonly duplicateRejected: boolean;
};

export function runAtlasSimulatedInstitutionalExchange(): AtlasSimulatedExchangeResult {
  const clock = new FrozenClock(asUtcInstant('2026-11-28T10:00:00.000Z'));
  const vault = new EvidenceVault(clock);
  const allowed = new Set([SIM_US_CORRESPONDENT_PROFILE.institutionId]);
  const statementEngine = new StatementIngestionEngine(
  [
      {
        institutionId: SIM_US_CORRESPONDENT_PROFILE.institutionId,
        accountId: SIM_STATEMENT_ACCOUNT,
        sunreyCustomerId: 'cust_sim_atlas',
      },
    ],
    (institutionId) => allowed.has(institutionId),
  );

  const gateway = new AtlasInstitutionalIntegrationGateway({
    clock,
    evidence: vault,
    allowedParticipantIds: allowed,
    statementEngine,
  });

  const steps: Record<AtlasSimScenarioStep, { ok: boolean; detail: string }> = {
    PAYMENT_REQUEST: { ok: false, detail: 'pending' },
    PAYMENT_ACCEPTANCE: { ok: false, detail: 'pending' },
    PENDING_EXECUTION: { ok: false, detail: 'pending' },
    SETTLEMENT_CONFIRMATION: { ok: false, detail: 'pending' },
    ACCOUNT_STATEMENT_UPDATE: { ok: false, detail: 'pending' },
    RECONCILIATION: { ok: false, detail: 'pending' },
    PAYMENT_RETURN: { ok: false, detail: 'pending' },
  };

  const outbound = gateway.buildOutboundXml(SIM_PAYMENT_REQUEST, SIM_US_CORRESPONDENT_PROFILE, 'pain.001');
  steps.PAYMENT_REQUEST = {
    ok: outbound.ok,
    detail: outbound.ok ? outbound.xml.slice(0, 80) : outbound.failures[0]?.message ?? 'build failed',
  };
  if (!outbound.ok) {
    return finalize(steps, gateway, false);
  }
  gateway.ingestInboundXml(outbound.xml, SIM_US_CORRESPONDENT_PROFILE, 'pain.001.001.09');

  const withMsgId = (messageId: string): InstitutionalFinancialMessage =>
    freezeInstitutionalFinancialMessage({ ...SIM_PAYMENT_REQUEST, messageId, lineageParentMessageId: SIM_PAYMENT_REQUEST.messageId });

  const acceptanceXml = gateway.buildOutboundXml(withMsgId('msg_sim_pain002_accp'), SIM_US_CORRESPONDENT_PROFILE, 'pain.002', undefined, {
    TxSts: 'ACCP',
    MsgId: 'msg_sim_pain002_accp',
  });
  if (acceptanceXml.ok) {
    const inboundAccept = gateway.ingestInboundXml(
      acceptanceXml.xml,
      SIM_US_CORRESPONDENT_PROFILE,
      'pain.002.001.10',
      SIM_PAYMENT_REQUEST.messageId,
    );
    steps.PAYMENT_ACCEPTANCE = {
      ok: inboundAccept.ok && inboundAccept.paymentStatus === 'ACCP',
      detail: inboundAccept.ok ? 'ACCP is acceptance only' : inboundAccept.failures[0]?.message ?? 'reject',
    };
  }

  const pendingXml = gateway.buildOutboundXml(withMsgId('msg_sim_pacs002_pdng'), SIM_US_CORRESPONDENT_PROFILE, 'pacs.002', undefined, {
    TxSts: 'PDNG',
    MsgId: 'msg_sim_pacs002_pdng',
  });
  if (pendingXml.ok) {
    const pending = gateway.ingestInboundXml(
      pendingXml.xml,
      SIM_US_CORRESPONDENT_PROFILE,
      'pacs.002.001.10',
      SIM_PAYMENT_REQUEST.messageId,
    );
    steps.PENDING_EXECUTION = {
      ok: pending.ok,
      detail: pending.ok ? 'PDNG mapped to processing' : pending.failures[0]?.message ?? 'reject',
    };
  }

  const settledXml = gateway.buildOutboundXml(withMsgId('msg_sim_pacs002_acsc'), SIM_US_CORRESPONDENT_PROFILE, 'pacs.002', undefined, {
    TxSts: 'ACSC',
    MsgId: 'msg_sim_pacs002_acsc',
  });
  if (settledXml.ok) {
    const settled = gateway.ingestInboundXml(
      settledXml.xml,
      SIM_US_CORRESPONDENT_PROFILE,
      'pacs.002.001.10',
      SIM_PAYMENT_REQUEST.messageId,
    );
    steps.SETTLEMENT_CONFIRMATION = {
      ok: settled.ok,
      detail: settled.ok ? 'ACSC treated as settlement finality' : settled.failures[0]?.message ?? 'reject',
    };
  }

  const statementBody = [
    '<GrpHdr>',
    '<MsgId>msg_camt053_001</MsgId>',
    `<CreDtTm>${clock.now()}</CreDtTm>`,
    '</GrpHdr>',
    '<Stmt>',
    `<Acct><Id>${SIM_STATEMENT_ACCOUNT}</Id></Acct>`,
    '<ElctrncSeqNb>1</ElctrncSeqNb>',
    '<Bal><Amt Ccy="USD">1250.50</Amt></Bal>',
    '</Stmt>',
  ].join('');
  const statementXml = `<?xml version="1.0" encoding="UTF-8"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08">${statementBody}</Document>`;
  const statement = gateway.ingestInboundXml(statementXml, SIM_US_CORRESPONDENT_PROFILE, 'camt.053.001.08');
  steps.ACCOUNT_STATEMENT_UPDATE = {
    ok: statement.ok,
    detail: statement.ok ? 'statement ingested with sequence tracking' : statement.failures[0]?.message ?? 'reject',
  };

  steps.RECONCILIATION = {
    ok: statement.ok,
    detail: 'provider snapshot would be compared in reconciliation bridge (simulation)',
  };

  const returnXml = gateway.buildOutboundXml(withMsgId('msg_sim_pacs004_retn'), SIM_US_CORRESPONDENT_PROFILE, 'pacs.004', undefined, {
    TxSts: 'RETN',
    MsgId: 'msg_sim_pacs004_retn',
  });
  if (returnXml.ok) {
    const returned = gateway.ingestInboundXml(
      returnXml.xml,
      SIM_US_CORRESPONDENT_PROFILE,
      'pacs.004.001.09',
      SIM_PAYMENT_REQUEST.messageId,
    );
    steps.PAYMENT_RETURN = {
      ok: returned.ok,
      detail: returned.ok ? 'pacs.004 return recorded' : returned.failures[0]?.message ?? 'reject',
    };
  }

  const duplicate = gateway.ingestInboundXml(outbound.xml, SIM_US_CORRESPONDENT_PROFILE, 'pain.001.001.09');
  const duplicateRejected =
    duplicate.ok === false && duplicate.failures.some((f) => f.code === 'DUPLICATE_MESSAGE_ID');
  return finalize(steps, gateway, duplicateRejected);
}

function finalize(
  steps: Record<AtlasSimScenarioStep, { ok: boolean; detail: string }>,
  gateway: AtlasInstitutionalIntegrationGateway,
  duplicateRejected: boolean,
): AtlasSimulatedExchangeResult {
  const chain = gateway.reconstructLineage(SIM_PAYMENT_REQUEST.messageId);
  return Object.freeze({
    steps: Object.freeze({ ...steps }),
    lineageDepth: chain.length,
    duplicateRejected,
  });
}