import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../../../config/src/clock.ts';
import { asCurrencyCode } from '../../../domain/src/currency.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import { EvidenceVault } from '../../../evidence/src/vault.ts';
import { Money } from '../../../money/src/money.ts';

import { freezeInstitutionalFinancialMessage } from './canonical-message.ts';
import { AtlasInstitutionalIntegrationGateway } from './gateway.ts';
import { ISO20022_SCHEMA_VERSIONS } from './iso20022/versions.ts';
import { normalizeIso20022PaymentStatus } from './status-engine.ts';
import { SIM_US_CORRESPONDENT_PROFILE } from './profiles/fixtures.ts';
import { runAtlasSimulatedInstitutionalExchange } from './simulation/exchange.ts';
import { SIM_PAYMENT_REQUEST } from './simulation/fixtures.ts';
import { parseSafeXml } from './xml/safe-xml.ts';

const NOW = asUtcInstant('2026-11-28T10:00:00.000Z');

describe('ATLAS ISO 20022 institutional gateway (SFF3-006)', () => {
  it('rejects unsafe XML payloads', () => {
    const entity = parseSafeXml('<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><Document>&e;</Document>');
    assert.equal(entity.ok, false);
    if (!entity.ok) {
      assert.ok(entity.error.code === 'XML_DTD_FORBIDDEN' || entity.error.code === 'XML_EXTERNAL_ENTITY');
    }
    const huge = parseSafeXml(`<Document>${'a'.repeat(600_000)}</Document>`);
    assert.equal(huge.ok, false);
  });

  it('maps ISO acceptance separately from settlement finality', () => {
    const accp = normalizeIso20022PaymentStatus('ACCP');
    assert.equal(accp.isAcceptanceOnly, true);
    assert.equal(accp.isSettlementFinality, false);
  const acsc = normalizeIso20022PaymentStatus('ACSC');
    assert.equal(acsc.isSettlementFinality, true);
    assert.equal(acsc.isAcceptanceOnly, false);
  });

  it('translates canonical payment to pain.001 and back with amount preserved', () => {
    const clock = new FrozenClock(NOW);
    const vault = new EvidenceVault(clock);
    const gateway = new AtlasInstitutionalIntegrationGateway({
      clock,
      evidence: vault,
      allowedParticipantIds: new Set([SIM_US_CORRESPONDENT_PROFILE.institutionId]),
    });
    const built = gateway.buildOutboundXml(SIM_PAYMENT_REQUEST, SIM_US_CORRESPONDENT_PROFILE, 'pain.001');
    assert.equal(built.ok, true);
    if (!built.ok) {
      return;
    }
    const ingested = gateway.ingestInboundXml(built.xml, SIM_US_CORRESPONDENT_PROFILE, 'pain.001.001.09');
    assert.equal(ingested.ok, true);
    if (ingested.ok) {
      assert.equal(ingested.message.amount?.minorUnits, 125_050n);
      assert.equal(ingested.message.currency, asCurrencyCode('USD'));
      assert.ok(ingested.evidenceId.length > 0);
    }
  });

  it('rejects duplicate message identifiers', () => {
    const clock = new FrozenClock(NOW);
    const vault = new EvidenceVault(clock);
    const gateway = new AtlasInstitutionalIntegrationGateway({
      clock,
      evidence: vault,
      allowedParticipantIds: new Set([SIM_US_CORRESPONDENT_PROFILE.institutionId]),
    });
    const built = gateway.buildOutboundXml(SIM_PAYMENT_REQUEST, SIM_US_CORRESPONDENT_PROFILE, 'pain.001');
    assert.equal(built.ok, true);
    if (!built.ok) {
      return;
    }
    assert.equal(gateway.ingestInboundXml(built.xml, SIM_US_CORRESPONDENT_PROFILE, 'pain.001.001.09').ok, true);
    const dup = gateway.ingestInboundXml(built.xml, SIM_US_CORRESPONDENT_PROFILE, 'pain.001.001.09');
    assert.equal(dup.ok, false);
    if (!dup.ok) {
      assert.ok(dup.failures.some((f) => f.code === 'DUPLICATE_MESSAGE_ID'));
    }
  });

  it('rejects invalid currency and amount on manual canonical message', () => {
    const clock = new FrozenClock(NOW);
    const vault = new EvidenceVault(clock);
    const gateway = new AtlasInstitutionalIntegrationGateway({
      clock,
      evidence: vault,
      allowedParticipantIds: new Set([SIM_US_CORRESPONDENT_PROFILE.institutionId]),
    });
    const bad = freezeInstitutionalFinancialMessage({
      messageId: 'msg_bad_001',
      institutionId: SIM_US_CORRESPONDENT_PROFILE.institutionId,
      instructionId: 'i1',
      endToEndId: 'e1',
      amount: Money.fromMinorUnits(0n, 'USD'),
      currency: asCurrencyCode('USD'),
      createdAt: NOW,
      remittanceInformation: 'test',
    });
    const built = gateway.buildOutboundXml(bad, SIM_US_CORRESPONDENT_PROFILE, 'pain.001');
    assert.equal(built.ok, false);
  });

  it('lists supported ISO 20022 schema versions for simulation', () => {
    assert.equal(ISO20022_SCHEMA_VERSIONS.length, 9);
  });

  it('runs the simulated institutional message exchange', () => {
    const result = runAtlasSimulatedInstitutionalExchange();
    assert.equal(result.steps.PAYMENT_REQUEST.ok, true);
    assert.equal(result.steps.PAYMENT_ACCEPTANCE.ok, true);
    assert.equal(result.steps.SETTLEMENT_CONFIRMATION.ok, true);
    assert.equal(result.steps.ACCOUNT_STATEMENT_UPDATE.ok, true);
    assert.equal(result.duplicateRejected, true);
    assert.ok(result.lineageDepth >= 1);
  });
});